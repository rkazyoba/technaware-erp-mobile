import type { IonGlyph } from '../constants/modulePresentation';
import type { ModuleColorFamily } from '../constants/modulePresentation';

export type ApprovalKindMeta = {
  icon: IonGlyph;
  colorFamily: ModuleColorFamily;
};

/** Visual metadata for unified approval inbox kinds (matches Laravel `UnifiedMobileApprovalService`). */
export const APPROVAL_KIND_META: Record<string, ApprovalKindMeta> = {
  requisition: { icon: 'reader-outline', colorFamily: 'teal' },
  purchase_order: { icon: 'document-text-outline', colorFamily: 'blue' },
  po_receipt: { icon: 'clipboard-outline', colorFamily: 'green' },
  non_po_receipt: { icon: 'receipt-outline', colorFamily: 'green' },
  supplier_return: { icon: 'arrow-undo-outline', colorFamily: 'coral' },
  delivery_note: { icon: 'car-outline', colorFamily: 'navy' },
  quotation: { icon: 'pricetag-outline', colorFamily: 'purple' },
  invoice: { icon: 'cash-outline', colorFamily: 'amber' },
  proforma_invoice: { icon: 'document-outline', colorFamily: 'amber' },
  payment_voucher: { icon: 'wallet-outline', colorFamily: 'slate' },
  petty_cash_site: { icon: 'people-outline', colorFamily: 'amber' },
  petty_cash_finance: { icon: 'wallet-outline', colorFamily: 'amber' },
  supplier_invoice: { icon: 'receipt-outline', colorFamily: 'slate' },
  store_issue: { icon: 'log-out-outline', colorFamily: 'navy' },
  store_receipt: { icon: 'log-in-outline', colorFamily: 'navy' },
  leave_request: { icon: 'calendar-outline', colorFamily: 'green' },
  leave_request_hr: { icon: 'calendar-outline', colorFamily: 'purple' },
  kpi_progress: { icon: 'trophy-outline', colorFamily: 'amber' },
};

export function approvalKindMeta(kind: string): ApprovalKindMeta {
  return APPROVAL_KIND_META[kind] ?? { icon: 'checkmark-circle-outline', colorFamily: 'slate' };
}
