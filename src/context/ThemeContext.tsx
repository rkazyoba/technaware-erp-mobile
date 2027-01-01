import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { applyColorPalette, type ColorMode } from '../constants/colors';
import { rebuildAppStyles } from '../styles/appStyles';
import { rebuildPinAuthStyles } from '../styles/pinAuthStyles';
import { loadStoredTheme, persistTheme } from '../utils/themeStorage';

type ThemeContextValue = {
  mode: ColorMode;
  ready: boolean;
  isDark: boolean;
  setMode: (mode: ColorMode) => void;
  toggleMode: () => void;
};

const ThemeContext = createContext<ThemeContextValue | null>(null);

function applyTheme(mode: ColorMode) {
  applyColorPalette(mode);
  rebuildAppStyles();
  rebuildPinAuthStyles();
}

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [mode, setModeState] = useState<ColorMode>('dark');
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let cancelled = false;
    void loadStoredTheme().then((stored) => {
      if (cancelled) {
        return;
      }
      applyTheme(stored);
      setModeState(stored);
      setReady(true);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const setMode = useCallback((next: ColorMode) => {
    applyTheme(next);
    setModeState(next);
    void persistTheme(next);
  }, []);

  const toggleMode = useCallback(() => {
    setMode(mode === 'dark' ? 'light' : 'dark');
  }, [mode, setMode]);

  const value = useMemo(
    () => ({
      mode,
      ready,
      isDark: mode === 'dark',
      setMode,
      toggleMode,
    }),
    [mode, ready, setMode, toggleMode],
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme(): ThemeContextValue {
  const ctx = useContext(ThemeContext);
  if (!ctx) {
    throw new Error('useTheme must be used within ThemeProvider');
  }
  return ctx;
}
