import React, { useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  TextStyle,
  View,
  ViewStyle,
} from 'react-native';
import { Feather } from '@expo/vector-icons';
import { chunkyShadows, colors, radius, space, typography } from './tokens';

export type ChunkyButtonVariant = 'primary' | 'gold' | 'brand' | 'surface' | 'ghost';
export type ChunkyButtonSize = 'sm' | 'md' | 'lg';

export interface ChunkyButtonProps {
  title: string;
  onPress: () => void;
  variant?: ChunkyButtonVariant;
  size?: ChunkyButtonSize;
  icon?: keyof typeof Feather.glyphMap;
  iconPosition?: 'left' | 'right';
  disabled?: boolean;
  loading?: boolean;
  fullWidth?: boolean;
  style?: ViewStyle;
  textStyle?: TextStyle;
  accessibilityLabel?: string;
}

export function ChunkyButton({
  title,
  onPress,
  variant = 'primary',
  size = 'md',
  icon,
  iconPosition = 'left',
  disabled = false,
  loading = false,
  fullWidth = false,
  style,
  textStyle,
  accessibilityLabel,
}: ChunkyButtonProps) {
  const [isPressed, setIsPressed] = useState(false);

  const getVariantStyles = (): { button: ViewStyle; text: TextStyle; iconColor: string } => {
    switch (variant) {
      case 'primary':
        return {
          button: chunkyShadows.action,
          text: { color: colors.inverse },
          iconColor: colors.inverse,
        };
      case 'gold':
        return {
          button: chunkyShadows.gold,
          text: { color: colors.inverse },
          iconColor: colors.inverse,
        };
      case 'brand':
        return {
          button: chunkyShadows.brand,
          text: { color: colors.inverse },
          iconColor: colors.inverse,
        };
      case 'surface':
        return {
          button: chunkyShadows.surface,
          text: { color: colors.inkWarm },
          iconColor: colors.inkWarm,
        };
      case 'ghost':
        return {
          button: {
            backgroundColor: 'transparent',
            borderWidth: 1.5,
            borderColor: colors.lineStrong,
          },
          text: { color: colors.ink },
          iconColor: colors.ink,
        };
    }
  };

  const getSizeStyles = (): { container: ViewStyle; text: TextStyle; iconSize: number } => {
    switch (size) {
      case 'sm':
        return {
          container: {
            minHeight: 40,
            paddingHorizontal: space.sm,
            paddingVertical: 6,
            borderRadius: radius.md,
          },
          text: {
            ...typography.label,
          },
          iconSize: 16,
        };
      case 'lg':
        return {
          container: {
            minHeight: 52,
            paddingHorizontal: space.lg,
            paddingVertical: 12,
            borderRadius: radius.lg,
          },
          text: {
            ...typography.heading,
          },
          iconSize: 22,
        };
      case 'md':
      default:
        return {
          container: {
            minHeight: 46,
            paddingHorizontal: space.md,
            paddingVertical: 10,
            borderRadius: radius.md,
          },
          text: {
            ...typography.label,
            fontSize: 15,
          },
          iconSize: 18,
        };
    }
  };

  const vStyles = getVariantStyles();
  const sStyles = getSizeStyles();

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel || title}
      accessibilityState={{ disabled: disabled || loading }}
      disabled={disabled || loading}
      onPress={onPress}
      onPressIn={() => setIsPressed(true)}
      onPressOut={() => setIsPressed(false)}
      style={[
        styles.base,
        vStyles.button,
        sStyles.container,
        fullWidth && styles.fullWidth,
        isPressed && styles.pressed,
        disabled && styles.disabled,
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator size="small" color={vStyles.text.color as string} />
      ) : (
        <View style={styles.contentRow}>
          {icon && iconPosition === 'left' && (
            <Feather
              name={icon}
              size={sStyles.iconSize}
              color={disabled ? colors.muted : vStyles.iconColor}
              style={styles.iconLeft}
            />
          )}
          <Text
            numberOfLines={1}
            style={[
              sStyles.text,
              vStyles.text,
              disabled && styles.disabledText,
              textStyle,
            ]}
          >
            {title}
          </Text>
          {icon && iconPosition === 'right' && (
            <Feather
              name={icon}
              size={sStyles.iconSize}
              color={disabled ? colors.muted : vStyles.iconColor}
              style={styles.iconRight}
            />
          )}
        </View>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  fullWidth: {
    width: '100%',
  },
  contentRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: {
    transform: [{ translateY: 2 }],
    borderBottomWidth: 2,
  },
  disabled: {
    backgroundColor: '#E8DDD0',
    borderColor: '#D8C8B6',
    borderBottomWidth: 2,
    shadowOpacity: 0,
    elevation: 0,
  },
  disabledText: {
    color: '#8A7A70',
  },
  iconLeft: {
    marginRight: space.xs,
  },
  iconRight: {
    marginLeft: space.xs,
  },
});
