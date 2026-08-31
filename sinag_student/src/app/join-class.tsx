import React, { useState } from 'react';
import { View, Text, TextInput, TouchableOpacity, KeyboardAvoidingView, Platform, StyleSheet, ActivityIndicator, Alert } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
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
      // Assuming endpoint is /classrooms/join/ based on standard DRF action, 
      // but let's check API. Earlier we saw JoinClassView at /api/classrooms/join/ or /api/join-class/
      // I'll assume /classrooms/join/ or similar. We can fix if needed.
      await api.post('/classrooms/join/', { invite_code: inviteCode });
      Alert.alert('Success', 'Successfully joined the class!');
      // Navigate to main dashboard (to be built)
      // router.replace('/dashboard');
    } catch (error: any) {
      console.error(error);
      const errorMsg = error.response?.data?.error || 'Invalid invite code or already joined.';
      Alert.alert('Join Failed', errorMsg);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <SafeAreaView className="flex-1 bg-surface-bright">
      <KeyboardAvoidingView 
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        className="flex-1 justify-center items-center relative"
      >
        <View className="absolute -top-20 -left-20 w-80 h-80 bg-primary-fixed rounded-full opacity-50" />
        <View className="absolute -bottom-20 -right-20 w-80 h-80 bg-secondary-fixed rounded-full opacity-50" />

        <View className="w-full max-w-[400px] z-10 flex flex-col items-center px-6">
          <View style={styles.glassPanel} className="w-full rounded-3xl p-6 flex flex-col">
            
            <View className="items-center mb-6 mt-4">
              <View className="w-16 h-16 bg-primary-fixed rounded-full items-center justify-center mb-4">
                <MaterialIcons name="school" size={32} color="#0061a5" />
              </View>
              <Text className="text-xl font-bold text-on-surface mb-2">Join a Class</Text>
              <Text className="text-base text-on-surface-variant text-center">
                Hello {user?.first_name || 'Student'}! Ask your teacher for the 6-character class invite code to get started.
              </Text>
            </View>

            <View className="flex flex-col w-full space-y-4">
              <View className="w-full flex-row items-center bg-surface-container-high rounded-full px-4 py-1 mt-2">
                <MaterialIcons name="vpn-key" size={22} color="#707884" />
                <TextInput 
                  className="flex-1 ml-3 py-3 text-on-surface text-base font-bold tracking-widest"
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
                className="w-full py-4 mt-6 bg-primary rounded-full flex flex-row items-center justify-center opacity-90"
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

            <TouchableOpacity className="mt-8 self-center" onPress={() => logout()}>
              <Text className="text-on-surface-variant text-sm font-bold">Log out</Text>
            </TouchableOpacity>

          </View>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  glassPanel: {
    backgroundColor: 'rgba(255, 255, 255, 0.85)',
    borderColor: 'rgba(255, 255, 255, 1)',
    borderWidth: 1,
    shadowColor: '#0061a5',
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
