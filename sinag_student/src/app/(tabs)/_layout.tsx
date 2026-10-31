import { Redirect, Tabs } from 'expo-router';
import { Feather } from '@expo/vector-icons';
import { ColorValue, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAuth } from '../../context/AuthContext';
import { beginJourney } from '../../../../sinag_shared/journeyMetrics';

type TabIconName = React.ComponentProps<typeof Feather>['name'];

function TabIcon({ name, color, focused }: { name: TabIconName; color: ColorValue; focused: boolean }) {
  return (
    <View style={[styles.iconFrame, focused && styles.iconFrameActive]}>
      <Feather name={name} size={21} color={color} />
    </View>
  );
}

export default function TabLayout() {
  const { user, isLoading } = useAuth();
  const insets = useSafeAreaInsets();
  const { fontScale } = useWindowDimensions();

  if (isLoading) return null;
  if (!user || user.role !== 'student') return <Redirect href="/sign-in" />;

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        animation: 'none',
        tabBarActiveTintColor: '#7A304A',
        tabBarInactiveTintColor: '#8A675C',
        tabBarLabelPosition: 'below-icon',
        tabBarLabelStyle: styles.label,
        tabBarLabel: ({ children, color }) => <Text style={[styles.label, { color }]} numberOfLines={2}>{children}</Text>,
        tabBarItemStyle: styles.item,
        tabBarHideOnKeyboard: true,
        tabBarStyle: [styles.bar, { height: 62 + Math.max(insets.bottom, 8) + Math.max(0, fontScale - 1) * 22, paddingBottom: Math.max(insets.bottom, 8) }],
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: 'Home',
          tabBarIcon: ({ color, focused }) => (
            <TabIcon name="home" color={color} focused={focused} />
          ),
        }}
      />
      <Tabs.Screen
        name="library"
        listeners={{ tabPress: () => beginJourney('student.library') }}
        options={{
          title: 'Library',
          tabBarIcon: ({ color, focused }) => (
            <TabIcon name="book-open" color={color} focused={focused} />
          ),
        }}
      />
      <Tabs.Screen
        name="skill-tree"
        listeners={{ tabPress: () => beginJourney('student.skill-tree') }}
        options={{
          title: 'Skill Tree',
          tabBarIcon: ({ color, focused }) => (
            <TabIcon name="git-branch" color={color} focused={focused} />
          ),
        }}
      />
      <Tabs.Screen
        name="leaderboard"
        options={{
          title: 'Ranks',
          tabBarIcon: ({ color, focused }) => (
            <TabIcon name="bar-chart-2" color={color} focused={focused} />
          ),
        }}
      />
      <Tabs.Screen
        name="profile"
        options={{
          title: 'Profile',
          tabBarIcon: ({ color, focused }) => (
            <TabIcon name="user" color={color} focused={focused} />
          ),
        }}
      />
      <Tabs.Screen
        name="shop"
        options={{
          title: 'Shop',
          lazy: false,
          animation: 'none',
          tabBarIcon: ({ color, focused }) => (
            <TabIcon name="shopping-bag" color={color} focused={focused} />
          ),
        }}
      />
    </Tabs>
  );
}

const styles = StyleSheet.create({
  bar: {
    marginHorizontal: 6,
    height: 66,
    paddingTop: 5,
    paddingBottom: 7,
    paddingHorizontal: 4,
    backgroundColor: '#FFFAE7',
    borderRadius: 20,
    borderWidth: 1,
    borderTopWidth: 1,
    borderColor: '#E9BC58',
    shadowColor: '#A64A25',
    shadowOffset: { width: 0, height: 5 },
    shadowOpacity: 0.06,
    shadowRadius: 16,
    elevation: 1,
  },
  item: { paddingVertical: 0 },
  label: { fontSize: 10, lineHeight: 12, fontWeight: '700', marginTop: 3, textAlign: 'center', flexShrink: 1 },
  iconFrame: {
    width: 34,
    height: 27,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: 'transparent',
  },
  iconFrameActive: { backgroundColor: '#F8E2E5', borderColor: '#E7BFCA' },
});
