import React from 'react';
import {
  StyleSheet,
  Text,
  View,
  ViewStyle,
} from 'react-native';
import { colors, radius, space, typography } from './tokens';

export type SkillStrengthType = 'new' | 'learning' | 'strong' | 'mastered';

export interface SkillStrengthBadgeProps {
  strength: SkillStrengthType;
  showLabel?: boolean;
  showPips?: boolean;
  size?: 'sm' | 'md';
  style?: ViewStyle;
}

export function SkillStrengthBadge({
  strength,
  showLabel = true,
  showPips = true,
  size = 'md',
  style,
}: SkillStrengthBadgeProps) {
  const config = getStrengthConfig(strength);

  return (
    <View
      style={[
        styles.container,
        {
          backgroundColor: config.bg,
          borderColor: config.border,
        },
        size === 'sm' && styles.containerSm,
        style,
      ]}
    >
      {showPips && (
        <View style={styles.pipsRow}>
          {[1, 2, 3, 4].map((pipIndex) => {
            const isActive = pipIndex <= config.pips;
            return (
              <View
                key={pipIndex}
                style={[
                  styles.pip,
                  size === 'sm' && styles.pipSm,
                  {
                    backgroundColor: isActive
                      ? config.color
                      : `${config.color}30`,
                  },
                ]}
              />
            );
          })}
        </View>
      )}

      {showLabel && (
        <Text
          numberOfLines={1}
          style={[
            styles.label,
            { color: config.color },
            size === 'sm' && styles.labelSm,
          ]}
        >
          {config.label}
        </Text>
      )}
    </View>
  );
}

function getStrengthConfig(strength: SkillStrengthType) {
  switch (strength) {
    case 'mastered':
      return {
        label: 'Mastered',
        pips: 4,
        color: colors.strengthMastered,
        bg: colors.successSoft,
        border: '#86EFAC',
      };
    case 'strong':
      return {
        label: 'Strong',
        pips: 3,
        color: colors.strengthStrong,
        bg: '#EFF6FF',
        border: '#93C5FD',
      };
    case 'learning':
      return {
        label: 'Learning',
        pips: 2,
        color: colors.strengthLearning,
        bg: colors.warningSoft,
        border: '#FDE68A',
      };
    case 'new':
    default:
      return {
        label: 'New',
        pips: 1,
        color: colors.strengthNew,
        bg: '#F5F2EE',
        border: '#D8C8B6',
      };
  }
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 3,
    paddingHorizontal: space.xs,
    borderRadius: radius.full,
    borderWidth: 1,
    gap: 6,
    flexShrink: 0,
  },
  containerSm: {
    paddingVertical: 2,
    paddingHorizontal: 6,
    gap: 4,
  },
  pipsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2.5,
  },
  pip: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  pipSm: {
    width: 4.5,
    height: 4.5,
    borderRadius: 2.5,
  },
  label: {
    ...typography.caption,
    fontSize: 12,
    fontWeight: '800',
  },
  labelSm: {
    fontSize: 11,
  },
});
