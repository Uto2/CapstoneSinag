import React, { useState } from 'react';
import {
  Pressable,
  StyleProp,
  StyleSheet,
  View,
  ViewStyle,
} from 'react-native';
import { colors, radius, shadows, space } from './tokens';

export type CardVariant = 'default' | 'elevated' | 'hero' | 'gold' | 'flat';

export interface CardProps {
  children: React.ReactNode;
  variant?: CardVariant;
  style?: StyleProp<ViewStyle>;
}

export function Card({ children, variant = 'default', style }: CardProps) {
  return (
    <View style={[styles.base, getVariantStyle(variant), style]}>
      {children}
    </View>
  );
}

export interface PressableCardProps extends CardProps {
  onPress: () => void;
  disabled?: boolean;
  accessibilityLabel?: string;
}

export function PressableCard({
  children,
  variant = 'default',
  onPress,
  disabled = false,
  accessibilityLabel,
  style,
}: PressableCardProps) {
  const [isPressed, setIsPressed] = useState(false);

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      onPressIn={() => setIsPressed(true)}
      onPressOut={() => setIsPressed(false)}
      style={[
        styles.base,
        getVariantStyle(variant),
        isPressed && styles.pressed,
        disabled && styles.disabled,
        style,
      ]}
    >
      {children}
    </Pressable>
  );
}

function getVariantStyle(variant: CardVariant): ViewStyle {
  switch (variant) {
    case 'elevated':
      return {
        backgroundColor: colors.surface,
        borderColor: colors.line,
        borderWidth: 1.5,
        borderBottomWidth: 3.5,
        borderBottomColor: colors.lineStrong,
        ...shadows.sm,
      };
    case 'hero':
      return {
        backgroundColor: colors.brandSoft,
        borderColor: colors.brand,
        borderWidth: 1.5,
        borderBottomWidth: 3.5,
        borderBottomColor: colors.brandDark,
        ...shadows.md,
      };
    case 'gold':
      return {
        backgroundColor: colors.goldSoft,
        borderColor: colors.goldLight,
        borderWidth: 1.5,
        borderBottomWidth: 3.5,
        borderBottomColor: colors.goldShade,
        ...shadows.sm,
      };
    case 'flat':
      return {
        backgroundColor: colors.surfaceWhite,
        borderColor: colors.lineLight,
        borderWidth: 1,
      };
    case 'default':
    default:
      return {
        backgroundColor: colors.surface,
        borderColor: colors.line,
        borderWidth: 1.5,
        ...shadows.sm,
      };
  }
}

const styles = StyleSheet.create({
  base: {
    borderRadius: radius.lg,
    padding: space.md,
    overflow: 'hidden',
  },
  pressed: {
    opacity: 0.92,
    transform: [{ translateY: 1 }],
  },
  disabled: {
    opacity: 0.6,
  },
});
