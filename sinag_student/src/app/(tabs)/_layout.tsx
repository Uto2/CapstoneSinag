import { Redirect, Tabs } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { ComponentProps } from 'react';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import YellowNavigationIcon, { type YellowNavigationName } from '../../components/YellowNavigationIcon';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAuth } from '../../context/AuthContext';

function TabIcon({ name, focused }: { name: YellowNavigationName; focused: boolean }) {
  return (
    <View style={styles.iconFrame}>
      <View style={styles.iconButton}>
        <YellowNavigationIcon name={name} />
      </View>
      <Text style={[styles.navLabel, focused && styles.activeLabel]}>{({ home: 'Home', library: 'Learn', ranks: 'Ranks', skills: 'Home', profile: 'Profile', shop: 'Shop' })[name]}</Text>
    </View>
  );
}

const visibleTabs = [
  { route: 'library', icon: 'library', label: 'Learn' },
  { route: 'leaderboard', icon: 'ranks', label: 'Ranks' },
  { route: 'skill-tree', icon: 'skills', label: 'Home' },
  { route: 'profile', icon: 'profile', label: 'Profile' },
  { route: 'shop', icon: 'shop', label: 'Shop' },
] as const;

type TabBarProps = Parameters<NonNullable<ComponentProps<typeof Tabs>['tabBar']>>[0];

function YellowTabBar({ state, navigation, insets }: TabBarProps) {
  return <View style={[styles.bar, { paddingBottom: insets.bottom }]}>
    <Svg pointerEvents="none" width="100%" height="100%" style={StyleSheet.absoluteFill}>
      <Defs><LinearGradient id="navYellow" x1="0" y1="0" x2="0" y2="1"><Stop offset="0" stopColor="#FFE991" /><Stop offset="0.55" stopColor="#FFDF6D" /><Stop offset="1" stopColor="#FFE582" /></LinearGradient></Defs>
      <Rect width="100%" height="100%" fill="url(#navYellow)" />
    </Svg>
    <View style={styles.tabRow}>
      {visibleTabs.map(tab => {
        const route = state.routes.find(candidate => candidate.name === tab.route);
        if (!route) return null;
        const focused = state.routes[state.index].key === route.key;
        return <Pressable key={route.key} accessibilityRole="tab" accessibilityLabel={tab.label} accessibilityState={{ selected: focused }} style={styles.tab} onPress={() => {
          const event = navigation.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
          if (!event.defaultPrevented && !focused) navigation.navigate(route.name, route.params);
        }} onLongPress={() => navigation.emit({ type: 'tabLongPress', target: route.key })}>
          {focused && <View pointerEvents="none" style={styles.selection} />}
          <TabIcon name={tab.icon} focused={focused} />
        </Pressable>;
      })}
    </View>
    <View pointerEvents="none" style={styles.barHighlight} />
  </View>;
}

export default function TabLayout() {
  const { user, isLoading } = useAuth();
  const insets = useSafeAreaInsets();

  if (isLoading) return null;
  if (!user || user.role !== 'student') return <Redirect href="/sign-in" />;

  return (
    <Tabs
      tabBar={props => <YellowTabBar {...props} />}
      initialRouteName="skill-tree"
      screenOptions={{
        headerShown: false,
        animation: 'none',
        tabBarActiveTintColor: '#654016',
        tabBarInactiveTintColor: '#795426',
        tabBarActiveBackgroundColor: '#F1CC50',
        tabBarInactiveBackgroundColor: 'transparent',
        tabBarShowLabel: false,
        tabBarBackground: () => <View pointerEvents="none" style={styles.barSurface}><View style={styles.barHighlight} /></View>,
        tabBarItemStyle: styles.item,
        tabBarIconStyle: styles.iconSlot,
        tabBarHideOnKeyboard: true,
        tabBarStyle: [styles.bar, { height: 60 + Math.max(insets.bottom, 8), paddingBottom: Math.max(insets.bottom, 8) }],
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: 'Home',
          href: null,
          tabBarIcon: ({ focused }) => (
            <TabIcon name="home" focused={focused} />
          ),
        }}
      />
      <Tabs.Screen
        name="library"
        options={{
          title: 'Library',
          tabBarIcon: ({ focused }) => (
            <TabIcon name="library" focused={focused} />
          ),
        }}
      />
      <Tabs.Screen
        name="leaderboard"
        options={{
          title: 'Ranks',
          tabBarIcon: ({ focused }) => (
            <TabIcon name="ranks" focused={focused} />
          ),
        }}
      />
      <Tabs.Screen
        name="skill-tree"
        options={{
          title: 'Home',
          tabBarIcon: ({ focused }) => (
            <TabIcon name="skills" focused={focused} />
          ),
        }}
      />
      <Tabs.Screen
        name="profile"
        options={{
          title: 'Profile',
          tabBarIcon: ({ focused }) => (
            <TabIcon name="profile" focused={focused} />
          ),
        }}
      />
      <Tabs.Screen
        name="shop"
        options={{
          title: 'Shop',
          lazy: false,
          animation: 'none',
          tabBarIcon: ({ focused }) => (
            <TabIcon name="shop" focused={focused} />
          ),
        }}
      />
    </Tabs>
  );
}

const styles = StyleSheet.create({
  bar: {
    paddingTop: 0,
    paddingHorizontal: 0,
    backgroundColor: '#FFE17C',
    borderTopWidth: 0,
    borderTopColor: '#FFF0B0',
    borderBottomWidth: 0,
    borderBottomColor: '#DBB249',
    borderBottomLeftRadius: 22,
    borderBottomRightRadius: 22,
    overflow: 'hidden',
    zIndex: 5,
    shadowColor: '#896021',
    shadowOffset: { width: 0, height: -2 },
    shadowOpacity: 0.08,
    shadowRadius: 4,
    elevation: 3,
  },
  barSurface: { position: 'absolute', top: 0, bottom: 0, left: 0, right: 0, backgroundColor: '#FFE17C' },
  barHighlight: { position: 'absolute', top: 0, left: 0, right: 0, height: 2, backgroundColor: '#FFF0AE' },
  tabRow: { flexDirection: 'row', height: 60 },
  tab: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  selection: { position: 'absolute', top: 0, bottom: 0, left: 0, right: 0, backgroundColor: 'rgba(217,163,25,0.20)' },
  item: { flex: 1, paddingVertical: 0 },
  iconSlot: { width: '100%', height: 60 },
  iconFrame: { width: '100%', height: 56, alignItems: 'center', justifyContent: 'center', gap: 1 },
  iconButton: { height: 35, alignItems: 'center', justifyContent: 'center' },
  navLabel: { color: '#795426', fontSize: 12, fontWeight: '700' },
  activeLabel: { color: '#654016' },
});
