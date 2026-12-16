import type { FuturePriceRule, ItemMasterRecord, PoRecord, PrRecord } from '../types/erp';

export interface RemainingPoLine {
  prItem: PrRecord['items'][number];
  orderedQty: number;
  remainingQty: number;
}

/** PO statuses that no longer commit PR quantity. */
const NON_COMMITTING_PO_STATUSES: PoRecord['status'][] = ['Returned to Applicant'];

const lineKey = (itemCode: string, location: string) =>
  `${itemCode.trim().toUpperCase()}|${(location || '').trim().toUpperCase()}`;

/** Quantity of each PR line still not on a committing PO (matched by item code + location). */
export function getRemainingPoLines(pr: PrRecord, pos: PoRecord[]): RemainingPoLine[] {
  const ordered = new Map<string, number>();
  pos
    .filter((po) => po.prNo === pr.prNo && !NON_COMMITTING_PO_STATUSES.includes(po.status))
    .forEach((po) =>
      po.items.forEach((it) => {
        const key = lineKey(it.itemCode, it.assignedLocation);
        ordered.set(key, (ordered.get(key) || 0) + it.poQty);
      })
    );
  return pr.items.map((prItem) => {
    const key = lineKey(prItem.itemCode, prItem.assignedLocation);
    const available = ordered.get(key) || 0;
    const orderedQty = Math.min(available, prItem.requestedQty);
    ordered.set(key, available - orderedQty);
    return { prItem, orderedQty, remainingQty: prItem.requestedQty - orderedQty };
  });
}

/** An approved PR becomes "Converted to PO" once every line is fully on PO. */
export function prStatusAfterPo(pr: PrRecord, pos: PoRecord[]): PrRecord['status'] {
  if (pr.status !== 'Approved' && pr.status !== 'Converted to PO') return pr.status;
  const fullyOrdered = getRemainingPoLines(pr, pos).every((l) => l.remainingQty <= 0);
  return fullyOrdered ? 'Converted to PO' : 'Approved';
}

export interface PoPriceInput {
  itemCode: string;
  vendor: string;
  orderDate: string;
  futurePrices: FuturePriceRule[];
  itemMaster: ItemMasterRecord[];
  override?: number;
}

/**
 * Unit price for a PO line: manual override → active vendor rule → active general rule → item master cost.
 * Returns price null when none applies, so the user must enter one (no fabricated default).
 */
export function resolvePoUnitPrice(input: PoPriceInput): {
  price: number | null;
  activeRule?: FuturePriceRule;
  nextFutureRule?: FuturePriceRule;
} {
  const code = input.itemCode.trim().toUpperCase();
  const rules = input.futurePrices.filter((fp) => fp.itemCode.trim().toUpperCase() === code);
  const newestFirst = (a: FuturePriceRule, b: FuturePriceRule) => b.effectiveDate.localeCompare(a.effectiveDate);
  const active = rules.filter((fp) => fp.effectiveDate <= input.orderDate);
  const activeRule =
    active.filter((fp) => fp.vendorName === input.vendor).sort(newestFirst)[0] ||
    active.filter((fp) => !fp.vendorName).sort(newestFirst)[0];
  const nextFutureRule = rules
    .filter((fp) => fp.effectiveDate > input.orderDate && (!fp.vendorName || fp.vendorName === input.vendor))
    .sort((a, b) => a.effectiveDate.localeCompare(b.effectiveDate))[0];
  const master = input.itemMaster.find((m) => m.itemCode.trim().toUpperCase() === code);
  const masterCost = master?.unitCost !== undefined && master.unitCost > 0 ? master.unitCost : null;
  const price = input.override !== undefined ? input.override : (activeRule?.unitPrice ?? masterCost);
  return { price, activeRule, nextFutureRule };
}
