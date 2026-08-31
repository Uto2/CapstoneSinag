import React, { useState } from 'react';
import { View, Text, TextInput, TouchableOpacity, KeyboardAvoidingView, Platform, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { MaterialIcons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';

export default function ForgotPasswordScreen() {
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  
  const router = useRouter();

  const handleUpdate = () => {
    if (password !== confirmPassword) {
      alert("Passwords don't match!");
      return;
    }
    // API logic for reset would go here
    alert('Password successfully updated!');
    router.replace('/');
  };

  return (
    <SafeAreaView className="flex-1 bg-surface">
      
      {/* TopAppBar */}
      <View className="absolute top-0 w-full z-50 bg-surface/80 rounded-b-lg border-b border-outline-variant/30 px-5 h-16 flex-row justify-center items-center shadow-sm">
        <Text className="text-2xl font-black tracking-tighter text-primary">SINAG</Text>
      </View>

      <KeyboardAvoidingView 
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        className="flex-1 justify-center items-center px-6 pt-16"
      >
        <View className="w-full max-w-[400px] z-10 flex flex-col items-center">
          
          <View className="text-center mb-8 mt-4 items-center">
            <Text className="text-3xl font-black text-primary mb-2 tracking-tighter">Welcome to SINAG!</Text>
            <Text className="text-base text-on-surface-variant">Please secure your account.</Text>
          </View>

          <View className="flex flex-col w-full space-y-4 gap-4">
            
            <View className="w-full flex-row items-center bg-surface-container-lowest rounded-full py-2 px-6 shadow-sm border border-surface-variant/50">
              <TextInput 
                className="flex-1 py-3 text-on-surface text-lg font-body"
                placeholder="New Password"
                placeholderTextColor="#707884"
                value={password}
                onChangeText={setPassword}
                secureTextEntry={!showPassword}
              />
              <TouchableOpacity onPress={() => setShowPassword(!showPassword)}>
                <MaterialIcons name={showPassword ? "visibility-off" : "visibility"} size={24} color="#707884" />
              </TouchableOpacity>
            </View>

            <View className="w-full flex-row items-center bg-surface-container-lowest rounded-full py-2 px-6 shadow-sm border border-surface-variant/50">
              <TextInput 
                className="flex-1 py-3 text-on-surface text-lg font-body"
                placeholder="Confirm New Password"
                placeholderTextColor="#707884"
                value={confirmPassword}
                onChangeText={setConfirmPassword}
                secureTextEntry={!showConfirmPassword}
              />
              <TouchableOpacity onPress={() => setShowConfirmPassword(!showConfirmPassword)}>
                <MaterialIcons name={showConfirmPassword ? "visibility-off" : "visibility"} size={24} color="#707884" />
              </TouchableOpacity>
            </View>

            <TouchableOpacity 
              className="w-full py-4 mt-6 bg-primary rounded-full items-center justify-center shadow-lg shadow-primary/40"
              onPress={handleUpdate}
            >
              <Text className="text-white font-bold text-lg uppercase tracking-widest">Update Security</Text>
            </TouchableOpacity>
            
          </View>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
