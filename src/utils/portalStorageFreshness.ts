export const PORTAL_SNAPSHOT_DISK_MAX_AGE_MS = 24 * 60 * 60 * 1000;

export function isPortalSnapshotFresh(
  networkAt: number,
  maxAgeMs = PORTAL_SNAPSHOT_DISK_MAX_AGE_MS,
): boolean {
  return typeof networkAt === 'number' && Date.now() - networkAt <= maxAgeMs;
}
