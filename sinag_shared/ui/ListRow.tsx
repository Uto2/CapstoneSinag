import React from 'react';
import {
  Pressable,
  StyleSheet,
  Text,
  View,
  ViewStyle,
} from 'react-native';
import { Feather } from '@expo/vector-icons';
import { colors, radius, space, typography } from './tokens';

export interface ListRowProps {
  title: string;
  subtitle?: string;
  leftElement?: React.ReactNode;
  leftIcon?: keyof typeof Feather.glyphMap;
  leftIconColor?: string;
  rightElement?: React.ReactNode;
  showChevron?: boolean;
  onPress?: () => void;
  disabled?: boolean;
  titleLines?: number;
  subtitleLines?: number;
  badge?: React.ReactNode;
  style?: ViewStyle;
}

export function ListRow({
  title,
  subtitle,
  leftElement,
  leftIcon,
  leftIconColor = colors.brand,
  rightElement,
  showChevron = false,
  onPress,
  disabled = false,
  titleLines = 1,
  subtitleLines = 1,
  badge,
  style,
}: ListRowProps) {
  const content = (
    <View style={[styles.container, style]}>
      {leftElement ? (
        <View style={styles.leftContainer}>{leftElement}</View>
      ) : leftIcon ? (
        <View style={styles.iconCircle}>
          <Feather name={leftIcon} size={20} color={leftIconColor} />
        </View>
      ) : null}

      <View style={styles.textContainer}>
        <View style={styles.titleRow}>
          <Text numberOfLines={titleLines} style={styles.title}>
            {title}
          </Text>
          {badge}
        </View>
        {subtitle ? (
          <Text numberOfLines={subtitleLines} style={styles.subtitle}>
            {subtitle}
          </Text>
        ) : null}
      </View>

      {rightElement ? (
        <View style={styles.rightContainer}>{rightElement}</View>
      ) : showChevron ? (
        <View style={styles.chevronContainer}>
          <Feather name="chevron-right" size={20} color={colors.muted} />
        </View>
      ) : null}
    </View>
  );

  if (onPress) {
    return (
      <Pressable
        accessibilityRole="button"
        disabled={disabled}
        onPress={onPress}
        style={({ pressed }) => [
          styles.pressable,
          pressed && styles.pressed,
          disabled && styles.disabled,
        ]}
      >
        {content}
      </Pressable>
    );
  }

  return content;
}

const styles = StyleSheet.create({
  pressable: {
    borderRadius: radius.md,
  },
  pressed: {
    backgroundColor: 'rgba(122, 48, 74, 0.06)',
  },
  disabled: {
    opacity: 0.5,
  },
  container: {
    minHeight: 56,
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: space.xs + 2,
    paddingHorizontal: space.xs,
    gap: space.sm,
  },
  leftContainer: {
    flexShrink: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconCircle: {
    width: 40,
    height: 40,
    borderRadius: radius.md,
    backgroundColor: colors.surfaceSubtle,
    borderWidth: 1,
    borderColor: colors.line,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  textContainer: {
    flex: 1,
    minWidth: 0,
    justifyContent: 'center',
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.xs,
  },
  title: {
    ...typography.label,
    fontSize: 15,
    color: colors.ink,
    flexShrink: 1,
  },
  subtitle: {
    ...typography.caption,
    color: colors.inkSecondary,
    marginTop: 2,
  },
  rightContainer: {
    flexShrink: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chevronContainer: {
    flexShrink: 0,
    width: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
