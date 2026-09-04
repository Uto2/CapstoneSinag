import React, { useState } from 'react';
import { View, Text, TextInput, TouchableOpacity, Image, StyleSheet, KeyboardAvoidingView, Platform, ActivityIndicator, Alert } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { MaterialIcons } from '@expo/vector-icons';
import { Link } from 'expo-router';
import { jwtDecode } from 'jwt-decode';
import api from '../lib/api';
import { useAuth } from '../context/AuthContext';

export default function LoginScreen() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const { login } = useAuth();

  const handleLogin = async () => {
    if (!email || !password) {
      Alert.alert('Error', 'Please enter your email and password.');
      return;
    }

    setIsLoading(true);
    try {
      const response = await api.post('/auth/login/', {
        username: email.trim().toLowerCase(),
        password: password.trim()
      });

      const { access, refresh } = response.data;
      const account = jwtDecode<{ role: string }>(access);
      if (account.role !== 'student') {
        Alert.alert('Student Account Required', 'Please use a student account to log in to this app.');
        return;
      }
      await login(access, refresh);
      // The router will automatically redirect to /join-class via _layout.tsx
    } catch (error: any) {
      console.error(error);
      const errorMsg = error.response?.data?.detail || 'Invalid email or password.';
      Alert.alert('Login Failed', errorMsg);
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
        {/* Ambient Background Elements (Fixed to be perfect circles) */}
        <View className="absolute -top-20 -left-20 w-80 h-80 bg-primary-fixed rounded-full opacity-50" />
        <View className="absolute -bottom-20 -right-20 w-80 h-80 bg-secondary-fixed rounded-full opacity-50" />

        {/* Main Content */}
        <View className="w-full max-w-[400px] z-10 flex flex-col items-center px-6">

          {/* Logo Area */}
          <View className="mb-8 flex flex-col items-center">
            <View className="w-32 h-32 flex items-center justify-center p-4 rounded-full bg-surface-container-lowest shadow-sm">
              <Image
                source={require('../../assets/images/icon.png')}
                style={{ width: '100%', height: '100%', resizeMode: 'contain' }}
              />
            </View>
            <Text className="text-3xl font-bold text-primary mt-4 tracking-wider text-center">
              SINAG
            </Text>
          </View>

          {/* Login Card */}
          <View style={styles.glassPanel} className="w-full rounded-3xl p-6 flex flex-col">
            <View className="items-center mb-6">
              <Text className="text-xl font-bold text-on-surface mb-2">Welcome Back, Explorer!</Text>
              <Text className="text-base text-on-surface-variant text-center">Ready to continue your math quest?</Text>
            </View>

            <View className="flex flex-col w-full space-y-4">

              {/* Email Input */}
              <View className="w-full flex-row items-center bg-surface-container-high rounded-full px-4 py-1 mt-2">
                <MaterialIcons name="mail-outline" size={22} color="#707884" />
                <TextInput
                  className="flex-1 ml-3 py-3 text-on-surface text-base"
                  placeholder="Email address"
                  placeholderTextColor="#bfc7d5"
                  value={email}
                  onChangeText={setEmail}
                  autoCapitalize="none"
                  keyboardType="email-address"
                  autoComplete="email"
                />
              </View>

              {/* Password Input */}
              <View className="w-full flex-row items-center bg-surface-container-high rounded-full px-4 py-1 mt-4">
                <MaterialIcons name="lock-outline" size={22} color="#707884" />
                <TextInput
                  className="flex-1 ml-3 py-3 text-on-surface text-base"
                  placeholder="Password"
                  placeholderTextColor="#bfc7d5"
                  secureTextEntry={!showPassword}
                  value={password}
                  onChangeText={setPassword}
                />
                <TouchableOpacity onPress={() => setShowPassword(!showPassword)} className="p-2">
                  <MaterialIcons 
                    name={showPassword ? "visibility-off" : "visibility"} 
                    size={22} 
                    color="#707884" 
                  />
                </TouchableOpacity>
              </View>

              <View className="flex flex-row justify-end w-full px-2 mt-2">
                <Link href="/forgot-password" asChild>
                  <TouchableOpacity>
                    <Text className="font-bold text-sm text-primary">Forgot Password?</Text>
                  </TouchableOpacity>
                </Link>
              </View>

              {/* Primary Action */}
              <TouchableOpacity
                style={styles.glowingBtn}
                className="w-full py-4 mt-4 bg-primary rounded-full flex flex-row items-center justify-center opacity-90"
                onPress={handleLogin}
                disabled={isLoading}
              >
                {isLoading ? (
                  <ActivityIndicator color="#ffffff" size="small" />
                ) : (
                  <>
                    <Text className="text-on-primary font-bold text-sm uppercase tracking-wider mr-2">Log In</Text>
                    <MaterialIcons name="arrow-forward" size={18} color="#ffffff" />
                  </>
                )}
              </TouchableOpacity>
            </View>

            {/* Divider */}
            <View className="flex flex-row items-center justify-center w-full my-6 relative">
              <View className="absolute w-full h-[1px] bg-[#dee3ea]" />
              <View className="bg-surface-bright px-3">
                <Text className="text-sm font-bold text-on-surface-variant">OR</Text>
              </View>
            </View>

            <Link href={'/register' as any} asChild>
              <TouchableOpacity className="w-full py-3 bg-transparent border-2 border-primary rounded-full flex-row items-center justify-center">
                <MaterialIcons name="person-add" size={19} color="#0061a5" />
                <Text className="text-primary font-bold text-sm ml-3">Create Student Account</Text>
              </TouchableOpacity>
            </Link>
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
