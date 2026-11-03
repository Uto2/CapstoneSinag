import { Redirect, Tabs } from 'expo-router';
import { Feather } from '@expo/vector-icons';
import { ColorValue, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAuth } from '../../context/AuthContext';
import { beginJourney } from '../../../../sinag_shared/journeyMetrics';
import { colors, radius, shadows, space, typography } from '../../../../sinag_shared/ui/tokens';

type TabIconName = React.ComponentProps<typeof Feather>['name'];

function TabIcon({ name, color, focused }: { name: TabIconName; color: ColorValue; focused: boolean }) {
  return (
    <View style={[styles.iconFrame, focused && styles.iconFrameActive]}>
      <Feather name={name} size={22} color={focused ? colors.brand : color} />
    </View>
  );
}

export default function TabLayout() {
  const { user, isLoading } = useAuth();
  const insets = useSafeAreaInsets();
  const { fontScale } = useWindowDimensions();

  if (isLoading) return null;
  if (!user || user.role !== 'student') return <Redirect href="/sign-in" />;

  const bottomInset = Math.max(insets.bottom, 8);
  const barHeight = 64 + bottomInset + Math.max(0, fontScale - 1) * 16;

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        animation: 'none',
        tabBarActiveTintColor: colors.brand,
        tabBarInactiveTintColor: colors.muted,
        tabBarLabelPosition: 'below-icon',
        tabBarLabel: ({ children, focused }) => (
          <Text
            numberOfLines={1}
            style={[
              styles.label,
              { color: focused ? colors.brand : colors.muted },
              focused && styles.activeLabel,
            ]}
          >
            {children}
          </Text>
        ),
        tabBarItemStyle: styles.item,
        tabBarHideOnKeyboard: true,
        tabBarStyle: [
          styles.bar,
          {
            height: barHeight,
            paddingBottom: bottomInset,
          },
        ],
      }}
    >
      {/* 1. Today (Home) */}
      <Tabs.Screen
        name="index"
        options={{
          title: 'Today',
          tabBarIcon: ({ color, focused }) => (
            <TabIcon name="sun" color={color} focused={focused} />
          ),
        }}
      />

      {/* 2. Library (Modules, Lessons, Homework & Remedial) */}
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

      {/* 3. Skill Tree (RPG Prerequisite DAG) */}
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

      {/* 4. Leaderboard (Ranks - fixed design) */}
      <Tabs.Screen
        name="leaderboard"
        options={{
          title: 'Ranks',
          tabBarIcon: ({ color, focused }) => (
            <TabIcon name="award" color={color} focused={focused} />
          ),
        }}
      />

      {/* 5. Shop (Fixed design) */}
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

      {/* 6. Profile (Me) */}
      <Tabs.Screen
        name="profile"
        options={{
          title: 'Me',
          tabBarIcon: ({ color, focused }) => (
            <TabIcon name="user" color={color} focused={focused} />
          ),
        }}
      />

      {/* Hidden legacy tab */}
      <Tabs.Screen
        name="learn"
        options={{
          href: null,
        }}
      />
    </Tabs>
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
    ...shadows.md,
  },
  item: {
    paddingVertical: 2,
  },
  label: {
    fontSize: 11,
    lineHeight: 13,
    fontWeight: '700',
    marginTop: 2,
    textAlign: 'center',
  },
  activeLabel: {
    fontWeight: '900',
    color: colors.brand,
  },
  iconFrame: {
    width: 36,
    height: 28,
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
});
