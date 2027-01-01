import { colors } from './colors';

/** Shared palette for username/password login and PIN screens, matching the web auth layout. */
export const authTheme = {
  get bg() {
    return colors.pageBg;
  },
  get brandBg() {
    return colors.primaryNavy;
  },
  get surface() {
    return colors.surface;
  },
  get surfaceBorder() {
    return colors.borderSubtle;
  },
  get fieldBg() {
    return colors.surface;
  },
  get fieldBorder() {
    return colors.fieldBorder;
  },
  get text() {
    return colors.textPrimary;
  },
  get textMuted() {
    return colors.textSecondary;
  },
  get textLabel() {
    return colors.textPrimary;
  },
  get accent() {
    return colors.brand;
  },
  get accentOn() {
    return colors.brandOn;
  },
  get link() {
    return colors.brandLink;
  },
  get footer() {
    return colors.textSecondary;
  },
  brandText: '#FFFFFF',
  brandMuted: '#B6C3D6',
} as const;
