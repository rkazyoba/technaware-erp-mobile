import AsyncStorage from '@react-native-async-storage/async-storage';
import type { ColorMode } from '../constants/colors';

const THEME_KEY = 'erp-theme';

export async function loadStoredTheme(): Promise<ColorMode> {
  try {
    const value = await AsyncStorage.getItem(THEME_KEY);
    return value === 'light' ? 'light' : 'dark';
  } catch {
    return 'dark';
  }
}

export async function persistTheme(mode: ColorMode): Promise<void> {
  try {
    await AsyncStorage.setItem(THEME_KEY, mode);
  } catch {
    /* preference stays in memory for this session */
  }
}
