import type { MobilePortalBootstrap } from '../types/app';

/** True if the portal grants this explicit RBAC key (or wildcard). */
export function staffPortalHasPermission(portal: MobilePortalBootstrap | null | undefined, permission: string): boolean {
  if (!portal) {
    return false;
  }
  if (portal.has_wildcard) {
    return true;
  }
  return portal.permissions.includes(permission);
}

export function staffPortalHasAnyPermission(
  portal: MobilePortalBootstrap | null | undefined,
  permissions: readonly string[],
): boolean {
  return permissions.some((p) => staffPortalHasPermission(portal, p));
}

/**
 * Maps Store movements tab id → RBAC keys that grant StaffLogistics API list/detail access for that band.
 * Mirrors {@see StaffLogisticsController} guards.
 */
export const STORE_MOVEMENT_KIND_PERMISSIONS: Record<string, readonly string[]> = {
  k2s: ['erp.user.kitchen_to_store', 'erp.user.store_issues', 'erp.crud.kitchen_to_store.view'],
  s2k: ['erp.user.store_to_kitchen', 'erp.crud.store_to_kitchen.view'],
  inter_rcpt: ['erp.user.store_receipts', 'erp.approvals.store_receipts'],
  inter_issue: ['erp.user.store_issues', 'erp.approvals.store_issues'],
};

const STORE_MOVEMENT_KIND_ORDER = ['k2s', 's2k', 'inter_rcpt', 'inter_issue'] as const;

const STORE_MOVEMENT_KIND_FEATURES: Record<(typeof STORE_MOVEMENT_KIND_ORDER)[number], string> = {
  k2s: 'store_issues.kitchen',
  s2k: 'store_issues.kitchen',
  inter_rcpt: 'store_issues.receipt_store',
  inter_issue: 'store_issues.issue_store',
};

/** True when the tenant module/feature map allows this key. Missing maps stay open until bootstrap loads. */
export function portalTenantFeatureEnabled(
  portal: MobilePortalBootstrap | null | undefined,
  feature: string,
): boolean {
  const map = portal?.tenant_modules;
  if (!map || typeof map !== 'object') {
    return true;
  }
  return map[feature] === true;
}

export function portalKitchenMovementsEnabled(portal: MobilePortalBootstrap | null | undefined): boolean {
  return portalTenantFeatureEnabled(portal, 'store_issues.kitchen');
}

/** Tab ids the current user may use under Store movements (native lists). */
export function visibleStoreMovementKindsForPortal(portal: MobilePortalBootstrap | null): string[] {
  return STORE_MOVEMENT_KIND_ORDER.filter(
    (id) =>
      portalTenantFeatureEnabled(portal, STORE_MOVEMENT_KIND_FEATURES[id]) &&
      staffPortalHasAnyPermission(portal, STORE_MOVEMENT_KIND_PERMISSIONS[id] ?? []),
  );
}
