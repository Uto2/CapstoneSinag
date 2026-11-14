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
  const barHeight = 64 + bottomInset + Math.max(0, fontScale - 1) * 16;

  const tabs: { key: TeacherTabKey; label: string; icon: keyof typeof Feather.glyphMap; badge?: number }[] = [
    { key: 'today', label: 'Today', icon: 'sun' },
    { key: 'classes', label: 'Classes', icon: 'layers' },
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
    marginHorizontal: 8,
    marginBottom: 4,
    backgroundColor: colors.surface,
    borderRadius: radius.xxl,
    borderWidth: 1.5,
    borderTopWidth: 1.5,
    borderColor: colors.lineStrong,
    borderBottomWidth: 3.5,
    borderBottomColor: colors.lineStrong,
    paddingTop: 6,
    paddingHorizontal: 4,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
    ...shadows.md,
  },
  tabItem: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 2,
  },
  iconFrame: {
    width: 38,
    height: 30,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
    borderColor: 'transparent',
  },
  iconFrameActive: {
    backgroundColor: colors.brandSoft,
    borderColor: '#E7BFCA',
  },
  label: {
    fontSize: 12,
    lineHeight: 14,
    fontWeight: '700',
    marginTop: 2,
    textAlign: 'center',
  },
  activeLabel: {
    fontWeight: '900',
    color: colors.brand,
  },
  badgePill: {
    position: 'absolute',
    top: -3,
    right: -5,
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
