import React from 'react';
import { View, Text, ScrollView, TouchableOpacity, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { MaterialIcons, FontAwesome5 } from '@expo/vector-icons';
import { useAuth } from '../../context/AuthContext';
import { useRouter } from 'expo-router';

export default function HomeDashboardScreen() {
  const { user, logout } = useAuth();
  const router = useRouter();

  const handleLogout = () => {
    // Navigate strictly to the root layout FIRST before clearing state
    router.replace('/');
    // Clear state after routing so the Layout Guard doesn't drop the transition
    setTimeout(async () => {
      await logout();
    }, 100);
  };

  return (
    <SafeAreaView className="flex-1 bg-surface-bright" edges={['top', 'left', 'right']}>
      <ScrollView className="flex-1 px-5 pt-4" showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 100 }}>
        
        {/* Header Section */}
        <View className="flex-row justify-between items-center mb-8">
          <View>
            <Text className="text-on-surface-variant text-base">Welcome back,</Text>
            <Text className="text-on-surface text-2xl font-bold">{user?.first_name || 'Explorer'}!</Text>
          </View>
          <TouchableOpacity 
            onPress={handleLogout}
            className="w-12 h-12 bg-primary-fixed rounded-full items-center justify-center border-2 border-surface-container-high shadow-sm"
          >
            <MaterialIcons name="logout" size={24} color="#0061a5" />
          </TouchableOpacity>
        </View>

        {/* Daily Streak Card */}
        <View style={styles.card} className="w-full bg-white rounded-3xl p-5 mb-6 flex-row items-center">
          <View className="w-14 h-14 bg-secondary-fixed rounded-2xl items-center justify-center mr-4">
            <FontAwesome5 name="fire-alt" size={26} color="#d94b00" />
          </View>
          <View className="flex-1">
            <Text className="text-on-surface-variant font-bold text-sm">CURRENT STREAK</Text>
            <Text className="text-on-surface text-2xl font-black">3 Days</Text>
          </View>
          <View>
            <Text className="text-primary font-bold text-sm bg-primary-fixed px-3 py-1 rounded-full">+10 XP</Text>
          </View>
        </View>

        {/* Gamification Quick Access */}
        <View className="flex-row justify-between w-full mb-6">
          <TouchableOpacity 
            className="flex-1 bg-white rounded-2xl items-center py-4 mr-2"
            style={styles.card}
            onPress={() => router.push('/shop')}
          >
            <MaterialIcons name="storefront" size={28} color="#d94b00" />
            <Text className="text-on-surface-variant text-xs font-bold mt-2">Shop</Text>
          </TouchableOpacity>
          
          <TouchableOpacity 
            className="flex-1 bg-white rounded-2xl items-center py-4 mr-2"
            style={styles.card}
            onPress={() => router.push('/mistake-vault')}
          >
            <MaterialIcons name="lock-outline" size={28} color="#0061a5" />
            <Text className="text-on-surface-variant text-xs font-bold mt-2">Vault</Text>
          </TouchableOpacity>

          <TouchableOpacity 
            className="flex-1 bg-white rounded-2xl items-center py-4"
            style={styles.card}
            onPress={() => router.push('/leaderboard')}
          >
            <MaterialIcons name="leaderboard" size={28} color="#1e8e3e" />
            <Text className="text-on-surface-variant text-xs font-bold mt-2">Rank</Text>
          </TouchableOpacity>
        </View>

        {/* Current Quest Section */}
        <Text className="text-on-surface text-lg font-bold mb-4">Current Quest</Text>
        <TouchableOpacity 
          style={styles.card} 
          className="w-full bg-white rounded-3xl p-5 mb-6"
          onPress={() => router.push('/quest/lesson')}
        >
          <View className="flex-row items-center mb-3">
            <View className="w-10 h-10 bg-primary-fixed rounded-full items-center justify-center mr-3">
              <MaterialIcons name="functions" size={20} color="#0061a5" />
            </View>
            <View className="flex-1">
              <Text className="text-on-surface font-bold text-base">Algebra Basics</Text>
              <Text className="text-on-surface-variant text-xs">Isolating Variables</Text>
            </View>
            <MaterialIcons name="chevron-right" size={24} color="#707884" />
          </View>
          
          {/* Progress Bar */}
          <View className="w-full">
            <View className="flex-row justify-between mb-1">
              <Text className="text-on-surface-variant text-xs font-bold">Progress</Text>
              <Text className="text-primary text-xs font-bold">40%</Text>
            </View>
            <View className="w-full h-2 bg-surface-container-high rounded-full overflow-hidden">
              <View className="h-full bg-primary rounded-full" style={{ width: '40%' }} />
            </View>
          </View>
        </TouchableOpacity>

        {/* Recent Activity */}
        <Text className="text-on-surface text-lg font-bold mb-4">Recent Activity</Text>
        <View style={styles.card} className="w-full bg-white rounded-3xl p-5 flex-col space-y-4">
          
          <View className="flex-row items-center">
            <View className="w-10 h-10 bg-[#e6f4ea] rounded-full items-center justify-center mr-3">
              <MaterialIcons name="check-circle" size={20} color="#1e8e3e" />
            </View>
            <View className="flex-1">
              <Text className="text-on-surface font-bold text-sm">Passed Pre-Test</Text>
              <Text className="text-on-surface-variant text-xs">Fractions & Decimals</Text>
            </View>
            <Text className="text-on-surface-variant text-xs font-bold">+50 XP</Text>
          </View>

          <View className="h-[1px] w-full bg-surface-container-highest my-1" />

          <View className="flex-row items-center">
            <View className="w-10 h-10 bg-secondary-fixed rounded-full items-center justify-center mr-3">
              <MaterialIcons name="emoji-events" size={20} color="#d94b00" />
            </View>
            <View className="flex-1">
              <Text className="text-on-surface font-bold text-sm">Unlocked Achievement</Text>
              <Text className="text-on-surface-variant text-xs">First Blood</Text>
            </View>
            <Text className="text-on-surface-variant text-xs font-bold">Today</Text>
          </View>

        </View>

      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  card: {
    shadowColor: '#0061a5',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.05,
    shadowRadius: 12,
    elevation: 3,
    borderWidth: 1,
    borderColor: 'rgba(0, 97, 165, 0.05)',
  }
});
