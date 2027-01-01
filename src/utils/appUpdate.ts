import { Platform } from 'react-native';
import { APP_INFO } from '../config/appInfo';
import { fetchStaffAppUpdate, type StaffAppUpdateInfo } from '../api';

export function installedStaffVersionCode(): number {
  const raw = String(APP_INFO.build ?? '').trim();
  const parsed = Number.parseInt(raw, 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
}

export async function checkStaffAppUpdate(): Promise<StaffAppUpdateInfo | null> {
  if (Platform.OS !== 'android') {
    return null;
  }

  const installed = installedStaffVersionCode();
  const response = await fetchStaffAppUpdate(installed);
  const data = response.data;
  const latestCode = Number(data.latest?.version_code ?? 0);

  if (!data.latest || latestCode <= 0) {
    return { ...data, update_available: false };
  }

  return {
    ...data,
    update_available: installed <= 0 || latestCode > installed,
  };
}
