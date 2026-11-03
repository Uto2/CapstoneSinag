import { Platform, TextStyle, ViewStyle } from 'react-native';

/**
 * SINAG Unified Mobile Design Tokens (2026)
 * Built on the warm Philippine sunshine palette established in the Shop and Leaderboard.
 */

export const colors = {
  // Brand Plum (Primary identity, headers, prominent teacher accents)
  brand: '#7A304A',
  brandDark: '#5C2037',
  brandSoft: '#F8E2E5',
  brandMuted: '#9B5B72',

  // Coin Gold (Achievements, level pips, streaks, rewards)
  gold: '#F5A514',
  goldLight: '#FFD96B',
  goldShade: '#C66E0A',
  goldSoft: '#FFF3C7',

  // Action Orange (Primary CTAs, continue buttons, interactive badges)
  action: '#F57431',
  actionDark: '#C95518',
  actionSoft: '#FFE4D4',

  // Warm Surfaces (Canvas and Cards)
  canvas: '#FFF4DD',
  surface: '#FFF8EC',
  surfaceWhite: '#FFFFFF',
  surfaceSubtle: '#F7EFE0',
  surfaceDark: '#3D2230',

  // Borders & Dividers
  line: '#EED9B4',
  lineStrong: '#D7A76A',
  lineLight: '#F7E6CE',

  // Typography Inks
  ink: '#3D2230',         // Deep plum/ink for primary text
  inkWarm: '#553A18',     // Deep warm brown
  inkSecondary: '#7A5F4E', // Medium warm muted for descriptions
  muted: '#8A6F5E',       // Secondary captions & placeholders
  inverse: '#FFFFFF',     // Text on dark/saturated backgrounds

  // Semantic Status
  success: '#15803D',
  successSoft: '#DCFCE7',
  warning: '#B45309',
  warningSoft: '#FEF3C7',
  danger: '#B42318',
  dangerSoft: '#FEE2E2',
  info: '#1D64B0',
  infoSoft: '#E0F2FE',

  // Skill Strengths
  strengthNew: '#8A7A70',
  strengthLearning: '#D97706',
  strengthStrong: '#2563EB',
  strengthMastered: '#15803D',
} as const;

export const space = {
  xxs: 4,
  xs: 8,
  sm: 12,
  md: 16,
  lg: 20,
  xl: 24,
  xxl: 32,
  huge: 48,
} as const;

export const radius = {
  xs: 6,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 24,
  full: 9999,
} as const;

/**
 * 7-Level System Font Typography Scale
 * Policy: No text element may use fontSize < 12sp.
 * All numeric stats and counters use fontVariant: ['tabular-nums'].
 */
export const typography = {
  display: {
    fontSize: 28,
    lineHeight: 34,
    fontWeight: '900',
    color: colors.ink,
  } as TextStyle,
  title: {
    fontSize: 22,
    lineHeight: 28,
    fontWeight: '800',
    color: colors.ink,
  } as TextStyle,
  heading: {
    fontSize: 18,
    lineHeight: 24,
    fontWeight: '800',
    color: colors.ink,
  } as TextStyle,
  body: {
    fontSize: 16,
    lineHeight: 24,
    fontWeight: '500',
    color: colors.ink,
  } as TextStyle,
  bodySm: {
    fontSize: 14,
    lineHeight: 20,
    fontWeight: '500',
    color: colors.inkSecondary,
  } as TextStyle,
  label: {
    fontSize: 13,
    lineHeight: 18,
    fontWeight: '700',
    color: colors.ink,
  } as TextStyle,
  caption: {
    fontSize: 12,
    lineHeight: 16,
    fontWeight: '600',
    color: colors.muted,
  } as TextStyle,
  tabular: {
    fontVariant: ['tabular-nums'],
  } as TextStyle,
};

/**
 * Tactile chunky button 3D bottom bevel definitions
 */
export const chunkyShadows = {
  action: {
    backgroundColor: colors.action,
    borderTopColor: '#FFAE60',
    borderLeftColor: '#F57431',
    borderRightColor: '#D9581A',
    borderBottomColor: '#B84511',
    borderTopWidth: 1,
    borderLeftWidth: 1,
    borderRightWidth: 1,
    borderBottomWidth: 4,
  } as ViewStyle,
  gold: {
    backgroundColor: colors.gold,
    borderTopColor: '#FFE588',
    borderLeftColor: '#F5A514',
    borderRightColor: '#D3800B',
    borderBottomColor: '#A85F04',
    borderTopWidth: 1,
    borderLeftWidth: 1,
    borderRightWidth: 1,
    borderBottomWidth: 4,
  } as ViewStyle,
  brand: {
    backgroundColor: colors.brand,
    borderTopColor: '#9D4564',
    borderLeftColor: '#7A304A',
    borderRightColor: '#5C2037',
    borderBottomColor: '#421425',
    borderTopWidth: 1,
    borderLeftWidth: 1,
    borderRightWidth: 1,
    borderBottomWidth: 4,
  } as ViewStyle,
  surface: {
    backgroundColor: colors.surface,
    borderTopColor: '#FFFFFF',
    borderLeftColor: '#FFF1D7',
    borderRightColor: '#D7A76A',
    borderBottomColor: '#B9793D',
    borderTopWidth: 1,
    borderLeftWidth: 1,
    borderRightWidth: 1,
    borderBottomWidth: 3,
  } as ViewStyle,
};

export const shadows = {
  sm: {
    shadowColor: '#4E2117',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.12,
    shadowRadius: 2,
    elevation: 2,
  } as ViewStyle,
  md: {
    shadowColor: '#4E2117',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.18,
    shadowRadius: 4,
    elevation: 3,
  } as ViewStyle,
  lg: {
    shadowColor: '#4E2117',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.22,
    shadowRadius: 8,
    elevation: 5,
  } as ViewStyle,
};
