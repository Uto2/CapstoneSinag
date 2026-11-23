import React from 'react';
import {
  ColorValue,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
  useWindowDimensions,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Feather } from '@expo/vector-icons';
import { colors, radius, shadows, space, typography } from './tokens';

import { useRouter } from 'expo-router';
import { teacherTabRoute, type TeacherHost, type TeacherTabKey } from '../teacherNavigation';

export interface TeacherBottomNavProps {
  activeTab: TeacherTabKey;
  host: TeacherHost;
  onDashboardTab?: (tab: 'today' | 'classes') => void;
  pendingReviewCount?: number;
}

export function TeacherBottomNav({
  activeTab,
  host,
  onDashboardTab,
  pendingReviewCount = 0,
}: TeacherBottomNavProps) {
  const router = useRouter();
  const onSelectTab = (tab: TeacherTabKey) => {
    if (tab === activeTab) return;
    if (onDashboardTab && (tab === 'today' || tab === 'classes')) onDashboardTab(tab);
    else router.replace(teacherTabRoute(host, tab));
  };
  const insets = useSafeAreaInsets();
  const { fontScale } = useWindowDimensions();
  const bottomInset = Math.max(insets.bottom, 8);
  const barHeight = 56 + bottomInset + Math.max(0, fontScale - 1) * 16;

  const tabs: { key: TeacherTabKey; label: string; icon: keyof typeof Feather.glyphMap; badge?: number }[] = [
    { key: 'today', label: 'Today', icon: 'sun' },
    { key: 'classes', label: 'Classes', icon: 'layers' },
    { key: 'heatmap', label: 'Heatmap', icon: 'grid' },
    { key: 'review', label: 'Review', icon: 'check-square', badge: pendingReviewCount },
    { key: 'profile', label: 'Profile', icon: 'user' },
  ];

  return (
    <View style={[styles.bar, { height: barHeight, paddingBottom: bottomInset }]}>
      {tabs.map((tab) => {
        const isFocused = activeTab === tab.key;
        return (
          <TouchableOpacity
            key={tab.key}
            accessibilityRole="tab"
            accessibilityState={{ selected: isFocused }}
            accessibilityLabel={`${tab.label} tab`}
            onPress={() => onSelectTab(tab.key)}
            style={styles.tabItem}
          >
            <View style={[styles.iconFrame, isFocused && styles.iconFrameActive]}>
              <Feather
                name={tab.icon}
                size={22}
                color={isFocused ? colors.brand : colors.muted}
              />
              {Boolean(tab.badge && tab.badge > 0) && (
                <View style={styles.badgePill}>
                  <Text style={styles.badgeText}>
                    {tab.badge! > 99 ? '99+' : tab.badge}
                  </Text>
                </View>
              )}
            </View>
            <Text
              numberOfLines={1}
              style={[
                styles.label,
                { color: isFocused ? colors.brand : colors.muted },
                isFocused && styles.activeLabel,
              ]}
            >
              {tab.label}
            </Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    backgroundColor: '#FFFFFF',
    borderTopWidth: 1,
    borderColor: colors.line,
    paddingTop: 3,
    paddingHorizontal: 8,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
    shadowOpacity: 0,
    elevation: 0,
  },
  tabItem: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 2,
  },
  iconFrame: {
    width: 44,
    height: 32,
    borderRadius: 0,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: 'transparent',
  },
  iconFrameActive: {
    backgroundColor: 'transparent',
    borderColor: 'transparent',
  },
  label: {
    fontSize: 11.5,
    lineHeight: 14,
    fontWeight: '700',
    marginTop: 3,
    textAlign: 'center',
  },
  activeLabel: {
    fontWeight: '800',
    color: colors.brand,
  },
  badgePill: {
    position: 'absolute',
    top: -3,
    right: -3,
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: colors.action,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
    borderWidth: 1.5,
    borderColor: colors.surfaceWhite,
  },
  badgeText: {
    color: colors.surfaceWhite,
    fontSize: 10,
    fontWeight: '900',
    ...typography.tabular,
  },
});
