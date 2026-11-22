import React from 'react';
import { Platform, Pressable, StyleSheet, Text, View, ViewStyle, TextStyle } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';

/**
 * SINAG Educator Studio 2.0 — Clean Studio Design System
 * Shares the exact Student UI brand palette (Warm Sunshine Cream, SINAG Royal Plum,
 * Solar Gold, and crisp warm borders) with refined, distraction-free studio surfaces
 * and Deep Violet reserved exclusively for SINAG AI Co-Pilot.
 */
export const teacherColors = {
  canvas: '#FFF8EA',
  surface: '#FFFFFF',
  surfaceWarm: '#FFFDF7',
  surfaceSubtle: '#FAF2E1',
  surfaceMuted: '#F3E7CE',
  border: '#EED9B4',
  borderSubtle: '#F5E7CE',
  borderStrong: '#D7A76A',

  primary: '#7A304A',
  primaryDark: '#5C2037',
  primarySoft: '#F8E2E5',
  primaryBorder: '#E7BFCA',

  action: '#F57431',
  actionSoft: '#FFE4D4',
  actionBorder: '#F9B995',

  gold: '#F5A514',
  goldSoft: '#FFF3C7',
  goldBorder: '#F6D27A',
  accentGoldSoft: '#FFF3C7',
  accentGoldText: '#92400E',

  ai: '#6D28D9',
  aiDark: '#5B21B6',
  aiSoft: '#F5F3FF',
  aiBorder: '#DDD6FE',
  aiViolet: '#6D28D9',
  aiVioletSoft: '#F5F3FF',
  aiVioletBorder: '#DDD6FE',

  success: '#15803D',
  successSoft: '#DCFCE7',
  successBorder: '#86EFAC',

  warning: '#B45309',
  warningSoft: '#FEF3C7',
  warningBorder: '#FDE68A',

  danger: '#B42318',
  dangerSoft: '#FEE2E2',
  dangerBorder: '#FCA5A5',

  info: '#1D64B0',
  infoSoft: '#E0F2FE',
  infoBorder: '#BAE6FD',

  ink: '#3D2230',
  inkSecondary: '#6E535F',
  inkMuted: '#8A6F5E',
  inkSubtle: '#AD9688',
  white: '#FFFFFF',
};

export const teacherCardShadow = {
  shadowColor: '#3D2230',
  shadowOpacity: 0.06,
  shadowRadius: 10,
  shadowOffset: { width: 0, height: 3 },
  elevation: 2,
};

export function gradePalette(gradeLevel: number) {
  switch (Number(gradeLevel)) {
    case 7:
      return { bg: '#FFF3C7', border: '#F6D27A', text: '#92400E', accent: '#F5A514', label: 'GRADE 7' };
    case 8:
      return { bg: '#F8E2E5', border: '#E7BFCA', text: '#7A304A', accent: '#7A304A', label: 'GRADE 8' };
    case 9:
      return { bg: '#E0F2FE', border: '#BAE6FD', text: '#1D4ED8', accent: '#2563EB', label: 'GRADE 9' };
    case 10:
      return { bg: '#DCFCE7', border: '#86EFAC', text: '#166534', accent: '#15803D', label: 'GRADE 10' };
    default:
      return { bg: teacherColors.primarySoft, border: teacherColors.primaryBorder, text: teacherColors.primary, accent: teacherColors.primary, label: `GRADE ${gradeLevel}` };
  }
}

export type BadgeTone = 'primary' | 'ai' | 'success' | 'warning' | 'danger' | 'neutral' | 'gold' | 'info';

export function badgeColors(tone: BadgeTone) {
  switch (tone) {
    case 'primary':
      return { bg: teacherColors.primarySoft, border: teacherColors.primaryBorder, text: teacherColors.primary };
    case 'ai':
      return { bg: teacherColors.aiSoft, border: teacherColors.aiBorder, text: teacherColors.ai };
    case 'success':
      return { bg: teacherColors.successSoft, border: teacherColors.successBorder, text: teacherColors.success };
    case 'warning':
      return { bg: teacherColors.warningSoft, border: teacherColors.warningBorder, text: teacherColors.warning };
    case 'danger':
      return { bg: teacherColors.dangerSoft, border: teacherColors.dangerBorder, text: teacherColors.danger };
    case 'gold':
      return { bg: teacherColors.goldSoft, border: teacherColors.goldBorder, text: '#92400E' };
    case 'info':
      return { bg: teacherColors.infoSoft, border: teacherColors.infoBorder, text: teacherColors.info };
    default:
      return { bg: teacherColors.surfaceSubtle, border: teacherColors.border, text: teacherColors.inkSecondary };
  }
}

export function StudioBadge({
  label,
  tone = 'neutral',
  icon,
  style,
  textStyle,
}: {
  label: string;
  tone?: BadgeTone;
  icon?: keyof typeof MaterialIcons.glyphMap;
  style?: ViewStyle;
  textStyle?: TextStyle;
}) {
  const palette = badgeColors(tone);
  return (
    <View style={[styles.badge, { backgroundColor: palette.bg, borderColor: palette.border }, style]}>
      {icon ? <MaterialIcons name={icon} size={13} color={palette.text} /> : null}
      <Text style={[styles.badgeText, { color: palette.text }, textStyle]} numberOfLines={1}>
        {label}
      </Text>
    </View>
  );
}

export function StudioProgressBar({
  value,
  tone = 'primary',
  height = 8,
}: {
  value: number;
  tone?: 'primary' | 'success' | 'warning' | 'danger' | 'ai';
  height?: number;
}) {
  const clamped = Math.max(0, Math.min(100, Number.isFinite(value) ? value : 0));
  const fill =
    tone === 'success'
      ? teacherColors.success
      : tone === 'warning'
        ? teacherColors.gold
        : tone === 'danger'
          ? teacherColors.danger
          : tone === 'ai'
            ? teacherColors.ai
            : teacherColors.primary;
  return (
    <View style={[styles.progressTrack, { height, borderRadius: height / 2 }]}>
      <View style={[styles.progressFill, { width: `${clamped}%`, backgroundColor: fill, borderRadius: height / 2 }]} />
    </View>
  );
}

export function StudioKpiCard({
  label,
  value,
  subtitle,
  icon,
  tone = 'primary',
  onPress,
}: {
  label: string;
  value: string | number;
  subtitle?: string;
  icon: keyof typeof MaterialIcons.glyphMap;
  tone?: BadgeTone;
  onPress?: () => void;
}) {
  const palette = badgeColors(tone);
  const content = (
    <View style={[styles.kpiCard, teacherCardShadow]}>
      <View style={styles.kpiTopRow}>
        <View style={[styles.kpiIconWrap, { backgroundColor: palette.bg, borderColor: palette.border }]}>
          <MaterialIcons name={icon} size={19} color={palette.text} />
        </View>
        {onPress ? <MaterialIcons name="arrow-forward" size={16} color={teacherColors.inkMuted} /> : null}
      </View>
      <Text style={styles.kpiValue}>{value}</Text>
      <Text style={styles.kpiLabel}>{label}</Text>
      {subtitle ? <Text style={styles.kpiSubtitle}>{subtitle}</Text> : null}
    </View>
  );
  if (onPress) {
    return (
      <Pressable onPress={onPress} style={({ pressed }) => [{ flex: 1, minWidth: 105 }, pressed && { opacity: 0.85 }]}>
        {content}
      </Pressable>
    );
  }
  return <View style={{ flex: 1, minWidth: 105 }}>{content}</View>;
}

const styles = StyleSheet.create({
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 999,
    borderWidth: 1,
    alignSelf: 'flex-start',
  },
  badgeText: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.2,
  },
  progressTrack: {
    width: '100%',
    backgroundColor: teacherColors.surfaceMuted,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
  },
  kpiCard: {
    flex: 1,
    backgroundColor: teacherColors.surface,
    borderRadius: 16,
    padding: 13,
    borderWidth: 1,
    borderColor: teacherColors.border,
  },
  kpiTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  kpiIconWrap: {
    width: 34,
    height: 34,
    borderRadius: 11,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  kpiValue: {
    fontSize: 22,
    lineHeight: 26,
    fontWeight: '800',
    color: teacherColors.ink,
    fontVariant: ['tabular-nums'],
  },
  kpiLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: teacherColors.inkSecondary,
    marginTop: 2,
  },
  kpiSubtitle: {
    fontSize: 11,
    color: teacherColors.inkMuted,
    marginTop: 2,
    lineHeight: 15,
  },
});
