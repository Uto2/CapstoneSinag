import React, { type ComponentProps } from 'react';
import { Redirect, Tabs } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import NavigationArtwork, { NavigationArtworkName } from '../../components/NavigationArtwork';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAuth } from '../../context/AuthContext';
import { beginJourney } from '../../../../sinag_shared/journeyMetrics';

const visibleTabs = [
  { route: 'index', icon: 'home', label: 'Today' },
  { route: 'library', icon: 'library', label: 'Library' },
  { route: 'skill-tree', icon: 'skills', label: 'Skill Tree' },
  { route: 'leaderboard', icon: 'ranks', label: 'Ranks' },
  { route: 'shop', icon: 'shop', label: 'Shop' },
  { route: 'profile', icon: 'profile', label: 'Me' },
] as const;

type TabBarProps = Parameters<NonNullable<ComponentProps<typeof Tabs>['tabBar']>>[0];

function TabIcon({
  name,
  focused,
  label,
}: {
  name: NavigationArtworkName;
  focused: boolean;
  label: string;
}) {
  return (
    <View style={styles.iconFrame}>
      <View style={[styles.iconButton, focused && styles.activeIconButton]}>
        <NavigationArtwork name={name} size={28} />
      </View>
      <Text numberOfLines={1} style={[styles.navLabel, focused && styles.activeLabel]}>
        {label}
      </Text>
    </View>
  );
}

function YellowTabBar({ state, navigation, insets }: TabBarProps) {
  const bottomPadding = Math.max(insets.bottom, 6);
  return (
    <View style={[styles.bar, { paddingBottom: bottomPadding }]}>
      <Svg pointerEvents="none" width="100%" height="100%" style={StyleSheet.absoluteFill}>
        <Defs>
          <LinearGradient id="navYellow" x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor="#FFE991" />
            <Stop offset="0.55" stopColor="#FFDF6D" />
            <Stop offset="1" stopColor="#FFE582" />
          </LinearGradient>
        </Defs>
        <Rect width="100%" height="100%" fill="url(#navYellow)" />
      </Svg>
      <View style={styles.tabRow}>
        {visibleTabs.map((tab) => {
          const route = state.routes.find((candidate) => candidate.name === tab.route);
          if (!route) return null;
          const focused = state.routes[state.index].key === route.key;
          return (
            <Pressable
              key={route.key}
              accessibilityRole="tab"
              accessibilityLabel={tab.label}
              accessibilityState={{ selected: focused }}
              style={styles.tab}
              onPress={() => {
                if (tab.route === 'library') beginJourney('student.library');
                if (tab.route === 'skill-tree') beginJourney('student.skill-tree');
                const event = navigation.emit({
                  type: 'tabPress',
                  target: route.key,
                  canPreventDefault: true,
                });
                if (!event.defaultPrevented && !focused) {
                  navigation.navigate(route.name, route.params);
                }
              }}
              onLongPress={() => navigation.emit({ type: 'tabLongPress', target: route.key })}
            >
              {focused && <View pointerEvents="none" style={styles.selection} />}
              <TabIcon name={tab.icon} focused={focused} label={tab.label} />
            </Pressable>
          );
        })}
      </View>
      <View pointerEvents="none" style={styles.barHighlight} />
    </View>
  );
}

export default function TabLayout() {
  const { user, isLoading } = useAuth();

  if (isLoading) return null;
  if (!user || user.role !== 'student') return <Redirect href="/sign-in" />;

  return (
    <Tabs
      tabBar={(props) => <YellowTabBar {...props} />}
      screenOptions={{
        headerShown: false,
        animation: 'none',
        tabBarHideOnKeyboard: true,
      }}
    >
      <Tabs.Screen name="index" options={{ title: 'Today' }} />
      <Tabs.Screen name="library" options={{ title: 'Library' }} />
      <Tabs.Screen name="skill-tree" options={{ title: 'Skill Tree' }} />
      <Tabs.Screen name="leaderboard" options={{ title: 'Ranks' }} />
      <Tabs.Screen name="shop" options={{ title: 'Shop', lazy: false }} />
      <Tabs.Screen name="profile" options={{ title: 'Me' }} />
      <Tabs.Screen name="learn" options={{ href: null }} />
    </Tabs>
  );
}

const styles = StyleSheet.create({
  bar: {
    backgroundColor: '#FFE17C',
    overflow: 'hidden',
    zIndex: 5,
    shadowColor: '#896021',
    shadowOffset: { width: 0, height: -2 },
    shadowOpacity: 0.12,
    shadowRadius: 5,
    elevation: 8,
    borderTopLeftRadius: 18,
    borderTopRightRadius: 18,
  },
  barHighlight: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: 2,
    backgroundColor: '#FFF0AE',
  },
  tabRow: {
    flexDirection: 'row',
    height: 58,
    alignItems: 'center',
  },
  tab: {
    flex: 1,
    height: '100%',
    alignItems: 'center',
    justifyContent: 'center',
  },
  selection: {
    position: 'absolute',
    top: 4,
    bottom: 4,
    left: 3,
    right: 3,
    borderRadius: 12,
    backgroundColor: 'rgba(217, 163, 25, 0.22)',
  },
  iconFrame: {
    width: '100%',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 1,
  },
  iconButton: {
    height: 30,
    alignItems: 'center',
    justifyContent: 'center',
  },
  activeIconButton: {
    transform: [{ scale: 1.08 }],
  },
  navLabel: {
    color: '#795426',
    fontSize: 10.5,
    fontWeight: '700',
  },
  activeLabel: {
    color: '#552D08',
    fontWeight: '900',
  },
});
