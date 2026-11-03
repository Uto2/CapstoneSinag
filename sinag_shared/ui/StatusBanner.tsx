import React from 'react';
import {
  Pressable,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
  ViewStyle,
} from 'react-native';
import { Feather } from '@expo/vector-icons';
import { colors, radius, space, typography } from './tokens';

export type StatusBannerType = 'offline' | 'syncing' | 'info' | 'warning' | 'error';

export interface StatusBannerProps {
  type: StatusBannerType;
  title: string;
  message?: string;
  actionLabel?: string;
  onAction?: () => void;
  onDismiss?: () => void;
  style?: ViewStyle;
}

export function StatusBanner({
  type,
  title,
  message,
  actionLabel,
  onAction,
  onDismiss,
  style,
}: StatusBannerProps) {
  const config = getBannerConfig(type);

  return (
    <View
      style={[
        styles.container,
        {
          backgroundColor: config.bg,
          borderColor: config.border,
        },
        style,
      ]}
    >
      <View style={styles.iconContainer}>
        <Feather name={config.icon} size={18} color={config.color} />
      </View>

      <View style={styles.textContainer}>
        <Text numberOfLines={1} style={[styles.title, { color: config.color }]}>
          {title}
        </Text>
        {message ? (
          <Text numberOfLines={2} style={styles.message}>
            {message}
          </Text>
        ) : null}
      </View>

      {actionLabel && onAction ? (
        <TouchableOpacity
          accessibilityRole="button"
          onPress={onAction}
          style={[styles.actionButton, { borderColor: config.border }]}
        >
          <Text style={[styles.actionText, { color: config.color }]}>
            {actionLabel}
          </Text>
        </TouchableOpacity>
      ) : onDismiss ? (
        <TouchableOpacity
          accessibilityRole="button"
          onPress={onDismiss}
          style={styles.closeButton}
          hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
        >
          <Feather name="x" size={16} color={colors.muted} />
        </TouchableOpacity>
      ) : null}
    </View>
  );
}

function getBannerConfig(type: StatusBannerType): {
  icon: keyof typeof Feather.glyphMap;
  color: string;
  bg: string;
  border: string;
} {
  switch (type) {
    case 'offline':
      return {
        icon: 'cloud-off',
        color: colors.warning,
        bg: colors.warningSoft,
        border: '#FDE68A',
      };
    case 'syncing':
      return {
        icon: 'refresh-cw',
        color: colors.info,
        bg: colors.infoSoft,
        border: '#BAE6FD',
      };
    case 'error':
      return {
        icon: 'alert-triangle',
        color: colors.danger,
        bg: colors.dangerSoft,
        border: '#FECACA',
      };
    case 'warning':
      return {
        icon: 'alert-circle',
        color: colors.warning,
        bg: colors.warningSoft,
        border: '#FDE68A',
      };
    case 'info':
    default:
      return {
        icon: 'info',
        color: colors.brand,
        bg: colors.brandSoft,
        border: '#FBCFE8',
      };
  }
}

const styles = StyleSheet.create({
  container: {
    minHeight: 46,
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: space.xs,
    paddingHorizontal: space.sm,
    borderRadius: radius.md,
    borderWidth: 1.5,
    gap: space.xs,
    marginBottom: space.sm,
  },
  iconContainer: {
    flexShrink: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  textContainer: {
    flex: 1,
    minWidth: 0,
    justifyContent: 'center',
  },
  title: {
    ...typography.label,
    fontSize: 13,
  },
  message: {
    ...typography.caption,
    color: colors.inkWarm,
    marginTop: 1,
  },
  actionButton: {
    flexShrink: 0,
    paddingVertical: 4,
    paddingHorizontal: space.xs + 2,
    borderRadius: radius.sm,
    borderWidth: 1,
    backgroundColor: colors.surfaceWhite,
  },
  actionText: {
    ...typography.caption,
    fontWeight: '800',
  },
  closeButton: {
    flexShrink: 0,
    padding: 4,
  },
});
