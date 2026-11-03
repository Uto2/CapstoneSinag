import React from 'react';
import {
  StyleSheet,
  Text,
  View,
  ViewStyle,
} from 'react-native';
import { MaterialIcons, Feather } from '@expo/vector-icons';
import { colors, radius, space, typography } from './tokens';

export interface StatTileProps {
  label: string;
  value: string | number;
  iconName?: keyof typeof Feather.glyphMap;
  materialIconName?: keyof typeof MaterialIcons.glyphMap;
  accentColor?: string;
  compact?: boolean;
  style?: ViewStyle;
}

export function StatTile({
  label,
  value,
  iconName,
  materialIconName,
  accentColor = colors.gold,
  compact = false,
  style,
}: StatTileProps) {
  if (compact) {
    return (
      <View style={[styles.compactContainer, style]}>
        <View
          style={[
            styles.compactIconCircle,
            { backgroundColor: `${accentColor}20` },
          ]}
        >
          {materialIconName ? (
            <MaterialIcons
              name={materialIconName}
              size={18}
              color={accentColor}
            />
          ) : iconName ? (
            <Feather name={iconName} size={16} color={accentColor} />
          ) : null}
        </View>
        <View style={styles.compactTextContainer}>
          <Text numberOfLines={1} style={styles.compactValue}>
            {value}
          </Text>
          <Text numberOfLines={1} style={styles.compactLabel}>
            {label}
          </Text>
        </View>
      </View>
    );
  }

  return (
    <View style={[styles.container, style]}>
      <View
        style={[
          styles.iconCircle,
          { backgroundColor: `${accentColor}20` },
        ]}
      >
        {materialIconName ? (
          <MaterialIcons
            name={materialIconName}
            size={22}
            color={accentColor}
          />
        ) : iconName ? (
          <Feather name={iconName} size={20} color={accentColor} />
        ) : null}
      </View>
      <Text numberOfLines={1} style={styles.value}>
        {value}
      </Text>
      <Text numberOfLines={1} style={styles.label}>
        {label}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    minWidth: 0,
    backgroundColor: colors.surface,
    borderWidth: 1.5,
    borderColor: colors.line,
    borderRadius: radius.md,
    padding: space.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconCircle: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: space.xs,
  },
  value: {
    ...typography.title,
    fontSize: 20,
    lineHeight: 24,
    color: colors.ink,
    ...typography.tabular,
  },
  label: {
    ...typography.caption,
    color: colors.inkSecondary,
    marginTop: 2,
    textAlign: 'center',
  },
  // Compact horizontal mode
  compactContainer: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderWidth: 1.5,
    borderColor: colors.line,
    borderRadius: radius.md,
    paddingVertical: space.xs + 2,
    paddingHorizontal: space.sm,
    gap: space.xs,
  },
  compactIconCircle: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  compactTextContainer: {
    flex: 1,
    minWidth: 0,
  },
  compactValue: {
    ...typography.label,
    fontSize: 15,
    lineHeight: 18,
    color: colors.ink,
    ...typography.tabular,
  },
  compactLabel: {
    ...typography.caption,
    fontSize: 11,
    lineHeight: 14,
    color: colors.muted,
  },
});
