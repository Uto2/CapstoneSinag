import React from 'react';
import {
  Pressable,
  StyleSheet,
  Text,
  View,
  ViewStyle,
} from 'react-native';
import { colors, radius, shadows, space, typography } from './tokens';

export interface SegmentTab {
  key: string;
  label: string;
  badge?: number;
}

export interface SegmentedControlProps {
  tabs: SegmentTab[];
  activeKey: string;
  onChange: (key: string) => void;
  style?: ViewStyle;
}

export function SegmentedControl({
  tabs,
  activeKey,
  onChange,
  style,
}: SegmentedControlProps) {
  return (
    <View style={[styles.container, style]}>
      {tabs.map((tab) => {
        const isActive = tab.key === activeKey;
        return (
          <Pressable
            key={tab.key}
            accessibilityRole="tab"
            accessibilityState={{ selected: isActive }}
            onPress={() => onChange(tab.key)}
            style={[styles.tab, isActive && styles.activeTab]}
          >
            <View style={styles.tabContent}>
              <Text
                numberOfLines={1}
                style={[styles.label, isActive && styles.activeLabel]}
              >
                {tab.label}
              </Text>
              {Boolean(tab.badge && tab.badge > 0) && (
                <View
                  style={[
                    styles.badge,
                    isActive ? styles.activeBadge : styles.inactiveBadge,
                  ]}
                >
                  <Text
                    style={[
                      styles.badgeText,
                      isActive ? styles.activeBadgeText : styles.inactiveBadgeText,
                    ]}
                  >
                    {tab.badge! > 99 ? '99+' : tab.badge}
                  </Text>
                </View>
              )}
            </View>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    minHeight: 46,
    flexDirection: 'row',
    backgroundColor: '#EFE7D8',
    borderRadius: radius.md,
    padding: 3,
    borderWidth: 1.5,
    borderColor: colors.line,
  },
  tab: {
    flex: 1,
    minHeight: 38,
    borderRadius: radius.sm + 2,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: space.xs,
  },
  activeTab: {
    backgroundColor: colors.surfaceWhite,
    borderWidth: 1,
    borderColor: colors.lineLight,
    ...shadows.sm,
  },
  tabContent: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
  },
  label: {
    ...typography.label,
    fontSize: 13,
    color: colors.inkSecondary,
    textAlign: 'center',
  },
  activeLabel: {
    color: colors.ink,
    fontWeight: '800',
  },
  badge: {
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    paddingHorizontal: 4,
    alignItems: 'center',
    justifyContent: 'center',
  },
  activeBadge: {
    backgroundColor: colors.action,
  },
  inactiveBadge: {
    backgroundColor: colors.lineStrong,
  },
  badgeText: {
    fontSize: 10,
    fontWeight: '900',
    ...typography.tabular,
  },
  activeBadgeText: {
    color: colors.surfaceWhite,
  },
  inactiveBadgeText: {
    color: colors.inkWarm,
  },
});
