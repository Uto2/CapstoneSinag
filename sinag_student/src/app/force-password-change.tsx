import React, { useState } from 'react';
import axios from 'axios';
import { View, Text, TextInput, TouchableOpacity, KeyboardAvoidingView, Platform, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { MaterialIcons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import api from '../lib/api';
import { useAuth } from '../context/AuthContext';

export default function ForcePasswordChangeScreen() {
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  
  const [isLoading, setIsLoading] = useState(false);
  const [message, setMessage] = useState({ text: '', type: '' });
  const router = useRouter();
  const { logout } = useAuth();

  const handleUpdate = async () => {
    setMessage({ text: '', type: '' });

    if (password !== confirmPassword) {
      setMessage({ text: "Passwords don't match!", type: 'error' });
      return;
    }
    if (password.length < 8) {
      setMessage({ text: "Password must be at least 8 characters.", type: 'error' });
      return;
    }
    
    setIsLoading(true);
    try {
      await api.post('/auth/change-password/', { new_password: password, confirm_password: confirmPassword });
      setMessage({ text: 'Password updated! Please sign in again with your new password.', type: 'success' });
      
      // Navigate strictly to the root layout FIRST before clearing state
      setTimeout(async () => {
        // First completely log the user out so the stale token is gone
        await logout();
        // Then manually push them to the login screen
        router.replace('/');
      }, 1500);

    } catch (error: unknown) {
      const data = axios.isAxiosError(error) ? error.response?.data : null;
      const errorMessage = data?.new_password?.join('\n')
        ?? data?.confirm_password?.join('\n')
        ?? data?.current_password?.join('\n')
        ?? data?.non_field_errors?.join('\n')
        ?? data?.error
        ?? data?.detail
        ?? 'Could not reach the server. Check your connection and try again.';
      setMessage({ text: errorMessage, type: 'error' });
    } finally {
      setIsLoading(false);
    }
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
            <Text className="text-sm text-on-surface-variant text-center mt-2">Use at least 8 characters. Avoid common passwords, only numbers, or a password similar to your username.</Text>
          </View>

          <View className="flex flex-col w-full space-y-4 gap-4">
            
            {message.text ? (
              <View className={`w-full p-3 rounded-xl border ${message.type === 'error' ? 'bg-error/10 border-error/30' : 'bg-primary/10 border-primary/30'}`}>
                <Text className={`text-center font-bold ${message.type === 'error' ? 'text-error' : 'text-primary'}`}>
                  {message.text}
                </Text>
              </View>
            ) : null}
            
            <View className="w-full flex-row items-center bg-surface-container-lowest rounded-full py-2 px-6 shadow-sm border border-surface-variant/50">
              <TextInput 
                className="flex-1 py-3 text-on-surface text-lg font-body"
                placeholder="New Password"
                autoCapitalize="none"
                autoCorrect={false}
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
                autoCapitalize="none"
                autoCorrect={false}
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
              className={`w-full py-4 mt-6 rounded-full items-center justify-center shadow-lg ${isLoading || !password || !confirmPassword ? 'bg-surface-variant' : 'bg-primary shadow-primary/40'}`}
              onPress={handleUpdate}
              disabled={isLoading || !password || !confirmPassword}
            >
              <Text className={`font-bold text-lg uppercase tracking-widest ${isLoading || !password || !confirmPassword ? 'text-on-surface-variant' : 'text-white'}`}>
                {isLoading ? 'Updating...' : 'Update Security'}
              </Text>
            </TouchableOpacity>

            <TouchableOpacity 
              className="w-full py-3 mt-2 rounded-full items-center justify-center"
              onPress={async () => {
                await logout();
                router.replace('/');
              }}
            >
              <Text className="font-bold text-base text-error">Cancel & Sign Out</Text>
            </TouchableOpacity>
            
          </View>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
