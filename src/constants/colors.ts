export type ColorMode = 'light' | 'dark';

export type ColorTokens = {
  primaryNavy: string;
  navyText: string;
  navyLabel: string;
  accentTeal: string;
  brand: string;
  brandLight: string;
  brandPale: string;
  brandLink: string;
  brandOn: string;
  pageBg: string;
  surface: string;
  surfaceSoft: string;
  textPrimary: string;
  textSecondary: string;
  textMuted: string;
  borderSubtle: string;
  fieldBorder: string;
  greetingBar: string;
  trendDown: string;
  trendUp: string;
  linkBlue: string;
  emphasis: string;
  statusApprovedBg: string;
  statusApprovedText: string;
  statusPendingBg: string;
  statusPendingText: string;
  statusRejectedBg: string;
  statusRejectedText: string;
  statusDraftBg: string;
  statusDraftText: string;
};

/** Technaware ERP Mobile — aligned with web ERP tokens (`tailwind.erp.config.js`). */
export const lightColors: ColorTokens = {
  primaryNavy: '#0B1A30',
  navyText: '#C9D4E5',
  navyLabel: '#7C8BA3',
  /** Existing screens read this name; the value is the web brand sky. */
  accentTeal: '#0EA5E9',
  brand: '#0EA5E9',
  brandLight: '#38BDF8',
  brandPale: '#F0F9FF',
  brandLink: '#0369A1',
  brandOn: '#04263D',
  pageBg: '#F5F7FB',
  surface: '#FFFFFF',
  surfaceSoft: '#F1F4F9',
  textPrimary: '#0F1B2D',
  textSecondary: '#5B6B82',
  textMuted: '#5B6B82',
  borderSubtle: '#E6EAF2',
  fieldBorder: '#D9DFEA',
  greetingBar: '#0B1A30',
  trendDown: '#B91C1C',
  trendUp: '#047857',
  linkBlue: '#0369A1',
  emphasis: '#0B1A30',
  statusApprovedBg: '#ECFDF5',
  statusApprovedText: '#047857',
  statusPendingBg: '#FFF7ED',
  statusPendingText: '#C2410C',
  statusRejectedBg: '#FEF2F2',
  statusRejectedText: '#B91C1C',
  statusDraftBg: '#F1F4F9',
  statusDraftText: '#5B6B82',
};

/** Dark tokens aligned with web `erp-dashboard-dark.css`. */
export const darkColors: ColorTokens = {
  primaryNavy: '#0B1A30',
  navyText: '#C9D4E5',
  navyLabel: '#7C8BA3',
  accentTeal: '#38BDF8',
  brand: '#0EA5E9',
  brandLight: '#38BDF8',
  brandPale: '#0C4A6E',
  brandLink: '#7DD3FC',
  brandOn: '#04263D',
  pageBg: '#0C0F14',
  surface: '#141A22',
  surfaceSoft: '#1A222C',
  textPrimary: '#F1F5F9',
  textSecondary: '#94A3B8',
  textMuted: '#94A3B8',
  borderSubtle: '#2A3441',
  fieldBorder: '#334155',
  greetingBar: '#0B1A30',
  trendDown: '#F87171',
  trendUp: '#34D399',
  linkBlue: '#7DD3FC',
  emphasis: '#F1F5F9',
  statusApprovedBg: '#064E3B',
  statusApprovedText: '#34D399',
  statusPendingBg: '#7C2D12',
  statusPendingText: '#FDBA74',
  statusRejectedBg: '#7F1D1D',
  statusRejectedText: '#FCA5A5',
  statusDraftBg: '#1A222C',
  statusDraftText: '#94A3B8',
};

export const colors: ColorTokens = { ...darkColors };

let colorMode: ColorMode = 'dark';

export function getColorMode(): ColorMode {
  return colorMode;
}

export function applyColorPalette(mode: ColorMode): void {
  colorMode = mode;
  const next = mode === 'dark' ? darkColors : lightColors;
  (Object.keys(next) as (keyof ColorTokens)[]).forEach((key) => {
    colors[key] = next[key];
  });
}

export const radii = {
  card: 16,
  field: 12,
  chip: 20,
} as const;
