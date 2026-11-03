import React from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  ViewStyle,
} from 'react-native';
import { colors, radius, space, typography } from './tokens';

export interface FilterChipItem {
  key: string;
  label: string;
  count?: number;
}

export interface FilterChipsProps {
  chips: FilterChipItem[];
  selectedKey: string;
  onSelect: (key: string) => void;
  style?: ViewStyle;
}

export function FilterChips({
  chips,
  selectedKey,
  onSelect,
  style,
}: FilterChipsProps) {
  return (
    <View style={[styles.wrapper, style]}>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.scrollContent}
      >
        {chips.map((chip) => {
          const isSelected = chip.key === selectedKey;
          return (
            <Pressable
              key={chip.key}
              accessibilityRole="button"
              accessibilityState={{ selected: isSelected }}
              onPress={() => onSelect(chip.key)}
              style={[
                styles.chip,
                isSelected ? styles.chipSelected : styles.chipUnselected,
              ]}
            >
              <Text
                numberOfLines={1}
                style={[
                  styles.label,
                  isSelected ? styles.labelSelected : styles.labelUnselected,
                ]}
              >
                {chip.label}
              </Text>
              {typeof chip.count === 'number' && (
                <View
                  style={[
                    styles.countPill,
                    isSelected ? styles.countSelected : styles.countUnselected,
                  ]}
                >
                  <Text
                    style={[
                      styles.countText,
                      isSelected ? styles.countTextSelected : styles.countTextUnselected,
                    ]}
                  >
                    {chip.count}
                  </Text>
                </View>
              )}
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    paddingVertical: space.xs,
  },
  scrollContent: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.xs,
    paddingHorizontal: space.xs,
  },
  chip: {
    minHeight: 36,
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 6,
    paddingHorizontal: space.sm,
    borderRadius: radius.full,
    borderWidth: 1.5,
    gap: 6,
  },
  chipSelected: {
    backgroundColor: colors.brand,
    borderColor: colors.brandDark,
  },
  chipUnselected: {
    backgroundColor: colors.surface,
    borderColor: colors.line,
  },
  label: {
    ...typography.caption,
    fontSize: 13,
  },
  labelSelected: {
    color: colors.inverse,
    fontWeight: '800',
  },
  labelUnselected: {
    color: colors.inkWarm,
    fontWeight: '700',
  },
  countPill: {
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderRadius: radius.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
  countSelected: {
    backgroundColor: 'rgba(255, 255, 255, 0.25)',
  },
  countUnselected: {
    backgroundColor: colors.surfaceSubtle,
  },
  countText: {
    fontSize: 11,
    fontWeight: '800',
    ...typography.tabular,
  },
  countTextSelected: {
    color: colors.inverse,
  },
  countTextUnselected: {
    color: colors.inkSecondary,
  },
});
