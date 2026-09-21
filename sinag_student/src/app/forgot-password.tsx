import React, { useState } from 'react';
import { View, Text, TextInput, TouchableOpacity, KeyboardAvoidingView, Platform, ScrollView } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { MaterialIcons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import api from '../lib/api';

export default function ForgotPasswordScreen() {
  const router = useRouter();
  
  const [step, setStep] = useState(1);
  const [isLoading, setIsLoading] = useState(false);
  const [message, setMessage] = useState({ text: '', type: '' });
  
  const [email, setEmail] = useState('');
  const [otp, setOtp] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const handleRequestOTP = async () => {
    setMessage({ text: '', type: '' });
    if (!email.trim()) return setMessage({ text: "Please enter your email.", type: 'error' });
    
    setIsLoading(true);
    try {
      const res = await api.post('/auth/request-password-reset/', { email: email.trim(), role: 'mobile' });
      setMessage({ text: res.data.message, type: 'success' });
      setStep(2);
    } catch (error: any) {
      setMessage({ text: error.response?.data?.error || 'Failed to request OTP.', type: 'error' });
    } finally {
      setIsLoading(false);
    }
  };

  const handleConfirmReset = async () => {
    setMessage({ text: '', type: '' });
    if (otp.length < 6 || newPassword.length < 6) {
      return setMessage({ text: "Please enter a valid OTP and a password (min 6 chars).", type: 'error' });
    }
    
    setIsLoading(true);
    try {
      const res = await api.post('/auth/confirm-password-reset/', { email: email.trim(), role: 'mobile', otp, new_password: newPassword });
      setMessage({ text: res.data.message, type: 'success' });
      setStep(3);
    } catch (error: any) {
      setMessage({ text: error.response?.data?.error || 'Invalid OTP.', type: 'error' });
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <SafeAreaView className="flex-1 bg-surface">
      
      {/* TopAppBar */}
      <View className="bg-surface rounded-b-lg border-b border-outline-variant/30 px-5 h-16 flex-row justify-between items-center shadow-sm">
        <TouchableOpacity accessibilityRole="button" accessibilityLabel="Back to login" onPress={() => router.replace('/sign-in')} className="p-2">
          <MaterialIcons name="arrow-back" size={24} color="#0061a5" />
        </TouchableOpacity>
        <Text className="text-xl font-black tracking-tighter text-primary">Reset Password</Text>
        <View className="w-10" />
      </View>

      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        className="flex-1"
      >
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ flexGrow: 1, justifyContent: 'center', alignItems: 'center', paddingHorizontal: 24, paddingVertical: 24 }}>
        <View className="w-full max-w-[400px] flex flex-col items-center">
          
          <View className="text-center mb-8 mt-4 items-center">
            <Text className="text-2xl font-black text-primary mb-2 tracking-tighter">
              {step === 1 ? 'Forgot Password?' : step === 2 ? 'Enter Code' : 'Success!'}
            </Text>
            <Text className="text-sm text-center text-on-surface-variant px-4">
              {step === 1 ? "Enter your email and we'll send a 6-digit code." : 
               step === 2 ? `Enter the code sent to ${email} and your new password.` : 
               "Your password has been successfully reset!"}
            </Text>
          </View>

          <View className="flex flex-col w-full space-y-4 gap-4">
            
            {message.text ? (
              <View className={`w-full p-3 rounded-xl border ${message.type === 'error' ? 'bg-error/10 border-error/30' : 'bg-primary/10 border-primary/30'}`}>
                <Text className={`text-center font-bold ${message.type === 'error' ? 'text-error' : 'text-primary'}`}>
                  {message.text}
                </Text>
              </View>
            ) : null}
            
            {step === 1 && (
              <View className="w-full">
                <View className="w-full flex-row items-center bg-surface-container-lowest rounded-full py-2 px-6 shadow-sm border border-surface-variant/50">
                  <MaterialIcons name="email" size={20} color="#707884" className="mr-2" />
                  <TextInput
                    className="flex-1 py-3 ml-2 text-on-surface text-base font-body"
                    placeholder="Enter your email"
                    placeholderTextColor="#707884"
                    value={email}
                    onChangeText={setEmail}
                    keyboardType="email-address"
                    autoCapitalize="none"
                    autoComplete="email"
                  />
                </View>

                <TouchableOpacity 
                  className={`w-full py-4 mt-6 rounded-full items-center justify-center shadow-lg ${isLoading || !email.trim() ? 'bg-surface-variant' : 'bg-primary shadow-primary/40'}`}
                  onPress={handleRequestOTP}
                  disabled={isLoading || !email.trim()}
                >
                  <Text className={`font-bold text-lg uppercase tracking-widest ${isLoading || !email.trim() ? 'text-on-surface-variant' : 'text-white'}`}>
                    {isLoading ? 'Sending...' : 'Send Code'}
                  </Text>
                </TouchableOpacity>
              </View>
            )}

            {step === 2 && (
              <View className="w-full">
                <View className="w-full flex-row items-center bg-surface-container-lowest rounded-full py-2 px-6 shadow-sm border border-surface-variant/50">
                  <MaterialIcons name="pin" size={20} color="#707884" className="mr-2" />
                  <TextInput 
                    className="flex-1 py-3 ml-2 text-on-surface text-lg font-monospace tracking-widest"
                    placeholder="123456"
                    placeholderTextColor="#707884"
                    value={otp}
                    onChangeText={setOtp}
                    keyboardType="number-pad"
                    maxLength={6}
                  />
                </View>

                <View className="w-full flex-row items-center bg-surface-container-lowest rounded-full py-2 px-6 shadow-sm border border-surface-variant/50 mt-2">
                  <MaterialIcons name="lock" size={20} color="#707884" className="mr-2" />
                  <TextInput 
                    className="flex-1 py-3 ml-2 text-on-surface text-base font-body"
                    placeholder="New Password"
                    placeholderTextColor="#707884"
                    value={newPassword}
                    onChangeText={setNewPassword}
                    secureTextEntry={!showPassword}
                  />
                  <TouchableOpacity onPress={() => setShowPassword(!showPassword)}>
                    <MaterialIcons name={showPassword ? "visibility-off" : "visibility"} size={24} color="#707884" />
                  </TouchableOpacity>
                </View>

                <TouchableOpacity 
                  className={`w-full py-4 mt-6 rounded-full items-center justify-center shadow-lg ${isLoading || otp.length < 6 || newPassword.length < 6 ? 'bg-surface-variant' : 'bg-primary shadow-primary/40'}`}
                  onPress={handleConfirmReset}
                  disabled={isLoading || otp.length < 6 || newPassword.length < 6}
                >
                  <Text className={`font-bold text-lg uppercase tracking-widest ${isLoading || otp.length < 6 || newPassword.length < 6 ? 'text-on-surface-variant' : 'text-white'}`}>
                    {isLoading ? 'Resetting...' : 'Reset Password'}
                  </Text>
                </TouchableOpacity>
              </View>
            )}

            {step === 3 && (
              <TouchableOpacity 
                className="w-full py-4 mt-6 rounded-full items-center justify-center shadow-lg bg-primary shadow-primary/40"
                onPress={() => router.replace('/sign-in')}
              >
                <Text className="font-bold text-lg uppercase tracking-widest text-white">
                  Return to Login
                </Text>
              </TouchableOpacity>
            )}
            
          </View>
        </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
