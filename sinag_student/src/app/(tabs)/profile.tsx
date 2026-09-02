import React from 'react';
import { View, Text, TouchableOpacity, ScrollView, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { MaterialIcons, FontAwesome5 } from '@expo/vector-icons';
import { useAuth } from '../../context/AuthContext';
import { useRouter } from 'expo-router';

export default function ProfileScreen() {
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
    <SafeAreaView className="flex-1 bg-surface-bright">
      <ScrollView className="flex-1 px-5 pt-8" contentContainerStyle={{ paddingBottom: 100 }}>
        
        {/* Header Profile Section */}
        <View className="items-center mb-8 relative">
          <View className="relative mb-4">
            <View className="w-40 h-40 rounded-full border-4 border-primary-container p-1 shadow-xl bg-surface-container items-center justify-center">
              <MaterialIcons name="person" size={80} color="#0061a5" style={{ opacity: 0.5 }} />
            </View>
            <View className="absolute bottom-1 right-1 bg-green-500 w-8 h-8 rounded-full border-4 border-white items-center justify-center">
              <MaterialIcons name="check" size={16} color="white" />
            </View>
          </View>
          
          <Text className="text-2xl font-black text-on-surface mb-1">
            {user?.first_name || 'Juan'} {user?.last_name || 'Dela Cruz'}
          </Text>
          <Text className="text-on-surface-variant font-bold text-sm uppercase tracking-widest mb-6">
            Level 12 Explorer
          </Text>

          <View className="w-full gap-3">
            <TouchableOpacity 
              className="w-full py-3 bg-primary rounded-full items-center shadow-lg"
              onPress={() => router.push('/avatar-creator')}
            >
              <Text className="text-white font-bold text-base">Customize Avatar</Text>
            </TouchableOpacity>
            
            <TouchableOpacity 
              className="w-full py-3 border-2 border-outline-variant rounded-full items-center"
              onPress={handleLogout}
            >
              <Text className="text-on-surface-variant font-bold text-base">Log Out</Text>
            </TouchableOpacity>
          </View>
        </View>

        {/* Bio */}
        <View className="bg-surface-container-lowest rounded-2xl p-6 shadow-sm border border-surface-variant mb-6">
          <Text className="font-bold text-lg text-on-surface mb-2">Bio</Text>
          <Text className="text-on-surface-variant leading-6">
            On a quest to conquer the Math Realms. Geometry is my sword, Algebra is my shield.
          </Text>
        </View>

        {/* Skill Masteries */}
        <View className="bg-surface-container-lowest rounded-2xl p-6 shadow-sm border border-surface-variant mb-6">
          <View className="flex-row justify-between items-center mb-6">
            <Text className="font-bold text-lg text-on-surface">Skill Masteries</Text>
            <MaterialIcons name="info-outline" size={20} color="#0061a5" />
          </View>

          <View className="flex-row justify-between mb-8">
            <View className="items-center">
              <View className="w-20 h-20 rounded-full border-4 border-surface-container items-center justify-center mb-2">
                <Text className="font-black text-lg">80%</Text>
              </View>
              <Text className="font-bold text-sm text-on-surface-variant">Algebra</Text>
            </View>
            <View className="items-center">
              <View className="w-20 h-20 rounded-full border-4 border-surface-container items-center justify-center mb-2">
                <Text className="font-black text-lg">55%</Text>
              </View>
              <Text className="font-bold text-sm text-on-surface-variant">Geometry</Text>
            </View>
            <View className="items-center">
              <View className="w-20 h-20 rounded-full border-4 border-surface-container items-center justify-center mb-2">
                <Text className="font-black text-lg">36%</Text>
              </View>
              <Text className="font-bold text-sm text-on-surface-variant">Stats</Text>
            </View>
          </View>

          <View className="gap-4">
            <View>
              <View className="flex-row justify-between mb-1">
                <Text className="font-bold text-sm text-on-surface">Critical Thinking</Text>
                <Text className="font-bold text-sm text-primary">Level 18</Text>
              </View>
              <View className="w-full h-2 bg-surface-container rounded-full overflow-hidden">
                <View className="h-full bg-primary w-[75%]" />
              </View>
            </View>
            <View>
              <View className="flex-row justify-between mb-1">
                <Text className="font-bold text-sm text-on-surface">Problem Solving</Text>
                <Text className="font-bold text-sm text-primary">Level 14</Text>
              </View>
              <View className="w-full h-2 bg-surface-container rounded-full overflow-hidden">
                <View className="h-full bg-primary w-[62%]" />
              </View>
            </View>
          </View>
        </View>

        {/* Recent Achievements */}
        <View className="mb-6">
          <Text className="font-bold text-lg text-on-surface mb-4">Recent Achievements</Text>
          <View className="flex-row gap-4">
            
            <View className="flex-1 bg-surface-container-lowest p-4 rounded-xl shadow-sm border border-surface-variant items-center text-center">
              <View className="w-12 h-12 rounded-full bg-orange-100 items-center justify-center mb-3">
                <MaterialIcons name="bolt" size={24} color="#f96800" />
              </View>
              <Text className="font-bold text-sm mb-1 text-center">Speed Demon</Text>
              <Text className="text-xs text-on-surface-variant text-center">Finish 5 quests under 2 mins</Text>
            </View>
            
            <View className="flex-1 bg-surface-container-lowest p-4 rounded-xl shadow-sm border border-surface-variant items-center text-center">
              <View className="w-12 h-12 rounded-full bg-blue-100 items-center justify-center mb-3">
                <MaterialIcons name="workspace-premium" size={24} color="#0061a5" />
              </View>
              <Text className="font-bold text-sm mb-1 text-center">Perfect Week</Text>
              <Text className="text-xs text-on-surface-variant text-center">Log in 7 days in a row</Text>
            </View>

          </View>
        </View>

      </ScrollView>
    </SafeAreaView>
  );
}
