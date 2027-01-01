import { Dimensions, StyleSheet } from 'react-native';
import { authTheme } from '../constants/authTheme';
import { colors, radii } from '../constants/colors';

const { width: SCREEN_WIDTH } = Dimensions.get('window');
const KEYPAD_HORIZONTAL_PADDING = 16;
const KEYPAD_GAP = 10;
const KEYPAD_COLUMNS = 3;
const KEY_WIDTH =
  (SCREEN_WIDTH - KEYPAD_HORIZONTAL_PADDING * 2 - KEYPAD_GAP * (KEYPAD_COLUMNS - 1)) / KEYPAD_COLUMNS;

function createPinAuthStyles() {
  return StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: authTheme.bg,
  },
  headerScroll: {
    flex: 1,
    backgroundColor: authTheme.bg,
  },
  headerScrollContent: {
    flexGrow: 1,
    alignItems: 'center',
    paddingBottom: 12,
  },
  keypadSection: {
    paddingHorizontal: KEYPAD_HORIZONTAL_PADDING,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: colors.borderSubtle,
    backgroundColor: colors.pageBg,
  },
  brandWrap: {
    width: '100%',
    alignItems: 'center',
  },
  brandPanel: {
    width: '100%',
    backgroundColor: authTheme.brandBg,
    alignItems: 'center',
    paddingTop: 20,
    paddingBottom: 24,
    paddingHorizontal: 24,
    marginBottom: 20,
    position: 'relative',
  },
  loginLogo: {
    width: Math.min(SCREEN_WIDTH - 80, 220),
    height: 52,
    marginBottom: 8,
  },
  loginLogoFallback: {
    width: Math.min(SCREEN_WIDTH - 80, 220),
    alignItems: 'center',
    marginBottom: 8,
    paddingVertical: 6,
  },
  loginLogoFallbackTitle: {
    color: authTheme.brandText,
    fontSize: 22,
    letterSpacing: 1.2,
    fontFamily: 'Outfit_700Bold',
  },
  loginLogoFallbackTagline: {
    color: authTheme.brandMuted,
    marginTop: 4,
    fontSize: 12,
    fontFamily: 'Outfit_400Regular',
  },
  securityIconOuter: {
    width: 96,
    height: 96,
    marginBottom: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  securityPhone: {
    width: 52,
    height: 78,
    borderRadius: 10,
    borderWidth: 2.5,
    borderColor: colors.emphasis,
    alignItems: 'center',
    paddingTop: 8,
  },
  securityPhoneScreen: {
    width: 38,
    height: 48,
    borderRadius: 4,
    backgroundColor: colors.brandPale,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
  },
  securityPhoneButton: {
    width: 14,
    height: 3,
    borderRadius: 2,
    backgroundColor: colors.emphasis,
    marginTop: 6,
  },
  securityLockBadge: {
    position: 'absolute',
    right: 8,
    bottom: 6,
    width: 30,
    height: 30,
    borderRadius: 8,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: colors.borderSubtle,
  },
  securityLockGlyph: {
    fontSize: 14,
  },
  pinHeading: {
    color: colors.textPrimary,
    fontSize: 22,
    fontFamily: 'Outfit_700Bold',
    marginBottom: 8,
    textAlign: 'center',
  },
  welcomeText: {
    color: colors.textSecondary,
    fontSize: 16,
    fontFamily: 'Outfit_400Regular',
    marginBottom: 24,
    textAlign: 'center',
    paddingHorizontal: 24,
  },
  pinDotsRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 18,
  },
  pinDot: {
    width: 48,
    height: 48,
    borderRadius: radii.field,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.fieldBorder,
    marginHorizontal: 7,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pinDotFilled: {
    backgroundColor: colors.brandPale,
    borderColor: colors.brand,
  },
  pinDotActive: {
    borderColor: colors.brand,
    backgroundColor: colors.surface,
  },
  pinDotCursor: {
    width: 2,
    height: 22,
    borderRadius: 1,
    backgroundColor: colors.brand,
  },
  pinDotBullet: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: colors.emphasis,
  },
  metaRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    width: '100%',
    maxWidth: 320,
    marginBottom: 20,
    paddingHorizontal: 24,
  },
  metaLink: {
    color: colors.brandLink,
    fontSize: 13,
    fontFamily: 'Outfit_600SemiBold',
  },
  biometricWrap: {
    alignItems: 'center',
    marginTop: 4,
    marginBottom: 8,
  },
  biometricButton: {
    width: 64,
    height: 64,
    borderRadius: radii.card,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 10,
  },
  biometricButtonDisabled: {
    opacity: 0.45,
  },
  biometricHint: {
    color: colors.textSecondary,
    fontSize: 13,
    fontFamily: 'Outfit_400Regular',
    textAlign: 'center',
  },
  keypad: {
    width: '100%',
  },
  keypadRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    marginBottom: KEYPAD_GAP,
  },
  keypadKey: {
    width: KEY_WIDTH,
    height: 52,
    borderRadius: radii.field,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    alignItems: 'center',
    justifyContent: 'center',
    marginHorizontal: KEYPAD_GAP / 2,
  },
  keypadKeyPressed: {
    backgroundColor: colors.brandPale,
    borderColor: colors.brand,
  },
  keypadKeyDisabled: {
    opacity: 0.45,
  },
  keypadKeySpacer: {
    width: KEY_WIDTH,
    height: 52,
    marginHorizontal: KEYPAD_GAP / 2,
  },
  keypadDigit: {
    color: colors.textPrimary,
    fontSize: 22,
    fontFamily: 'Outfit_500Medium',
  },
  keypadBackspace: {
    color: colors.textSecondary,
    fontSize: 20,
    fontFamily: 'Outfit_500Medium',
  },
  setupHint: {
    color: colors.textSecondary,
    textAlign: 'center',
    fontSize: 13,
    lineHeight: 19,
    fontFamily: 'Outfit_400Regular',
    marginBottom: 16,
    paddingHorizontal: 24,
    maxWidth: 360,
  },
  biometricToggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: colors.surface,
    borderRadius: radii.field,
    paddingHorizontal: 14,
    paddingVertical: 12,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    width: '100%',
    maxWidth: 320,
  },
  biometricToggleLabel: {
    color: colors.textPrimary,
    fontSize: 14,
    fontFamily: 'Outfit_500Medium',
  },
  biometricToggleHint: {
    color: colors.textSecondary,
    fontSize: 12,
    fontFamily: 'Outfit_400Regular',
    marginTop: 2,
  },
  biometricToggleButton: {
    width: 50,
    height: 28,
    borderRadius: 14,
    backgroundColor: colors.surfaceSoft,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    padding: 2,
    justifyContent: 'center',
  },
  biometricToggleButtonActive: {
    backgroundColor: colors.brand,
    borderColor: colors.brand,
  },
  biometricToggleKnob: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: colors.surface,
  },
  biometricToggleKnobActive: {
    alignSelf: 'flex-end',
  },
  cancelLinkWrap: {
    marginTop: 4,
    marginBottom: 8,
  },
  footerText: {
    color: colors.textSecondary,
    textAlign: 'center',
    fontSize: 12,
    fontFamily: 'Outfit_400Regular',
    marginTop: 10,
  },
  });
}

type PinAuthStyles = ReturnType<typeof createPinAuthStyles>;

let currentPinAuthStyles: PinAuthStyles = createPinAuthStyles();

export const pinAuthStyles: PinAuthStyles = new Proxy({} as PinAuthStyles, {
  get(_target, prop) {
    return currentPinAuthStyles[prop as keyof PinAuthStyles];
  },
});

export function rebuildPinAuthStyles() {
  currentPinAuthStyles = createPinAuthStyles();
}
