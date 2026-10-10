import { learningStyles, MobileScreen as SafeAreaView } from '../../../sinag_shared/mobileUI';
import React, { useState } from 'react';
import { View, Text, TextInput, TouchableOpacity, KeyboardAvoidingView, Platform, StyleSheet, ActivityIndicator, Alert } from 'react-native';

import { MaterialIcons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useAuth } from '../context/AuthContext';
import api from '../lib/api';

export default function JoinClassScreen() {
  const [inviteCode, setInviteCode] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const router = useRouter();
  const { user, logout } = useAuth();

  const handleJoinClass = async () => {
    if (!inviteCode) {
      Alert.alert('Error', 'Please enter a 6-character invite code.');
      return;
    }

    setIsLoading(true);
    try {
      await api.post('/classes/join/', { invite_code: inviteCode });
      Alert.alert('Success', 'Successfully joined the class!');
      router.replace('/(tabs)' as any);
    } catch (error: any) {
      console.error(error);
      const errorMsg = error.response?.data?.error || 'Invalid invite code or already joined.';
      Alert.alert('Join Failed', errorMsg);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <SafeAreaView className="flex-1 bg-light-card">
      <KeyboardAvoidingView 
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        className="flex-1 justify-center items-center relative"
      >
        <View className="absolute -top-20 -left-20 w-80 h-80 bg-primary-fixed rounded-full opacity-50" />
        <View className="absolute -bottom-20 -right-20 w-80 h-80 bg-secondary-fixed rounded-full opacity-50" />

        <View className="w-full max-w-[400px] z-10 flex flex-col items-center px-6">
          <View style={styles.glassPanel} className="w-full rounded-2xl p-6 flex flex-col">
            
            <View className="items-center mb-6 mt-4">
              <View className="w-16 h-16 bg-primary-fixed rounded-full items-center justify-center mb-4">
                <MaterialIcons name="school" size={32} color="#7A304A" />
              </View>
              <Text className="text-xl font-bold text-light-heading mb-2">Join a Class</Text>
              <Text className="text-base text-light-muted text-center">
                Hello {user?.first_name || 'Student'}! Ask your teacher for the 6-character class invite code to get started.
              </Text>
            </View>

            <View className="flex flex-col w-full space-y-4">
              <View className="w-full flex-row items-center bg-light-border rounded-full px-4 py-1 mt-2">
                <MaterialIcons name="vpn-key" size={22} color="#707884" />
                <TextInput 
                  className="flex-1 ml-3 py-3 text-light-heading text-base font-bold tracking-widest"
                  placeholder="X J 9 2 K 1"
                  placeholderTextColor="#bfc7d5"
                  value={inviteCode}
                  onChangeText={setInviteCode}
                  autoCapitalize="characters"
                  maxLength={6}
                />
              </View>

              <TouchableOpacity 
                style={styles.glowingBtn}
                className="w-full py-4 mt-6 bg-light-primary rounded-full flex flex-row items-center justify-center opacity-90"
                onPress={handleJoinClass}
                disabled={isLoading}
              >
                {isLoading ? (
                  <ActivityIndicator color="#ffffff" size="small" />
                ) : (
                  <>
                    <Text className="text-on-primary font-bold text-sm uppercase tracking-wider mr-2">Join Class</Text>
                    <MaterialIcons name="arrow-forward" size={18} color="#ffffff" />
                  </>
                )}
              </TouchableOpacity>
            </View>

            <TouchableOpacity className="mt-8 self-center" onPress={async () => { await logout(); router.replace('/sign-in'); }}>
              <Text className="text-light-muted text-sm font-bold">Log out</Text>
            </TouchableOpacity>

          </View>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = learningStyles({
  glassPanel: {
    backgroundColor: 'rgba(255, 255, 255, 0.85)',
    borderColor: 'rgba(255, 255, 255, 1)',
    borderWidth: 1,
    shadowColor: '#7A304A',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.1,
    shadowRadius: 24,
    elevation: 4,
  },
  glowingBtn: {
    shadowColor: '#0099ff',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.5,
    shadowRadius: 12,
    elevation: 8,
  }
});
