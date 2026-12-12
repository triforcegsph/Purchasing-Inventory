import type { PqtoRecord, PrLineItem, PrRecord } from '../types/erp';

/** PR statuses that may still be edited from the PQTO screen. */
export const PR_EDITABLE_STATUSES: PrRecord['status'][] = ['Draft', 'Pending Approval', 'Rejected'];

type PqtoLine = PqtoRecord['items'][number];

export function pqtoLineToPrLine(it: PqtoLine, requestedQty?: number): PrLineItem {
  const remaining = Math.max(0, it.pqtoQty - it.prOrderedQty);
  return {
    id: `pr-line-${Date.now()}-${Math.floor(Math.random() * 100000)}`,
    itemCode: it.itemCode,
    description: it.description,
    uom: it.pqtoUom,
    pqtoQty: remaining,
    requestedQty: requestedQty ?? (remaining > 0 ? remaining : 1),
    assignedLocation: it.assignedLocation,
  };
}
