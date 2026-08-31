import React, { useState } from 'react';
import { View, Text, TextInput, TouchableOpacity, KeyboardAvoidingView, Platform, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { MaterialIcons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';

export default function ForgotPasswordScreen() {
  const [email, setEmail] = useState('');
  const router = useRouter();

  const handleReset = () => {
    // API logic for reset would go here
    alert('Password reset link sent!');
    router.back();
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
            
            <TouchableOpacity onPress={() => router.back()} className="mb-4">
              <MaterialIcons name="arrow-back" size={24} color="#171c21" />
            </TouchableOpacity>

            <View className="items-center mb-6">
              <Text className="text-xl font-bold text-on-surface mb-2">Forgot Password?</Text>
              <Text className="text-base text-on-surface-variant text-center">
                Enter your email address to receive a password reset link.
              </Text>
            </View>

            <View className="flex flex-col w-full space-y-4">
              <View className="w-full flex-row items-center bg-surface-container-high rounded-full px-4 py-1 mt-2">
                <MaterialIcons name="mail-outline" size={22} color="#707884" />
                <TextInput 
                  className="flex-1 ml-3 py-3 text-on-surface text-base"
                  placeholder="Email Address"
                  placeholderTextColor="#bfc7d5"
                  value={email}
                  onChangeText={setEmail}
                  autoCapitalize="none"
                  keyboardType="email-address"
                />
              </View>

              <TouchableOpacity 
                style={styles.glowingBtn}
                className="w-full py-4 mt-6 bg-primary rounded-full flex flex-row items-center justify-center opacity-90"
                onPress={handleReset}
              >
                <Text className="text-on-primary font-bold text-sm uppercase tracking-wider mr-2">Send Reset Link</Text>
              </TouchableOpacity>
            </View>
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
