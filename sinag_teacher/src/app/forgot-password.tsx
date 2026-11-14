import { learningStyles, MobileScreen as SafeAreaView } from '../../../sinag_shared/mobileUI';
import React, { useState } from 'react';
import { View, Text, TextInput, Pressable, KeyboardAvoidingView, Platform, ScrollView, StyleSheet, ActivityIndicator } from 'react-native';

import { MaterialIcons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import api from '../lib/api';
import PasswordGuidance from '../../../sinag_shared/PasswordGuidance';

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
    if (!email) return setMessage({ text: "Please enter your email.", type: 'error' });
    
    setIsLoading(true);
    try {
      const res = await api.post('/auth/request-password-reset/', { email: email.trim(), role: 'teacher' });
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
    if (otp.length < 6 || !newPassword) {
      return setMessage({ text: 'Enter the complete six-digit code and a new password.', type: 'error' });
    }
    
    setIsLoading(true);
    try {
      const res = await api.post('/auth/confirm-password-reset/', { email: email.trim(), role: 'teacher', otp, new_password: newPassword });
      setMessage({ text: res.data.message, type: 'success' });
      setStep(3);
    } catch (error: any) {
      setMessage({ text: error.response?.data?.error || 'Invalid OTP.', type: 'error' });
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <SafeAreaView style={styles.screen}>
      <KeyboardAvoidingView 
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={styles.keyboardView}
      >
        <ScrollView style={{ width: '100%', flex: 1 }} contentContainerStyle={{ flexGrow: 1, alignItems: 'center', justifyContent: 'center', paddingVertical: 20 }} keyboardShouldPersistTaps="handled"><View style={styles.card}>
          
          <Pressable onPress={() => router.back()} style={styles.backButton}>
            <MaterialIcons name="arrow-back" size={24} color="#66717F" />
          </Pressable>

          <MaterialIcons name={step === 3 ? "check-circle" : "lock-reset"} size={56} color="#874723" />
          
          <Text style={styles.title}>
            {step === 1 ? 'Forgot Password?' : step === 2 ? 'Enter Code' : 'Success!'}
          </Text>
          <Text style={styles.text}>
            {step === 1 ? "Enter your email and we'll send a 6-digit code." : 
             step === 2 ? `Enter the code sent to ${email} and your new password.` : 
             "Your password has been successfully reset!"}
          </Text>

          {message.text ? (
            <View style={[styles.messageBox, message.type === 'error' ? styles.messageError : styles.messageSuccess]}>
              <Text style={[styles.messageText, message.type === 'error' ? styles.textError : styles.textSuccess]}>
                {message.text}
              </Text>
            </View>
          ) : null}

          {step === 1 && (
            <View style={{ width: '100%', marginTop: 20 }}>
              <View style={styles.inputContainer}>
                <MaterialIcons name="email" size={20} color="#707884" />
                <TextInput 
                  style={styles.input}
                  placeholder="Enter your email"
                  placeholderTextColor="#707884"
                  value={email}
                  onChangeText={setEmail}
                  keyboardType="email-address"
                  autoCapitalize="none"
                />
              </View>

              <Pressable 
                style={[styles.button, (isLoading || !email) && styles.buttonDisabled]} 
                onPress={handleRequestOTP}
                disabled={isLoading || !email}
              >
                {isLoading ? <ActivityIndicator color="#fff" /> : <Text style={styles.buttonText}>SEND CODE</Text>}
              </Pressable>
            </View>
          )}

          {step === 2 && (
            <View style={{ width: '100%', marginTop: 20 }}>
              <View style={styles.inputContainer}>
                <MaterialIcons name="pin" size={20} color="#707884" />
                <TextInput 
                  style={[styles.input, { letterSpacing: 4 }]}
                  placeholder="123456"
                  placeholderTextColor="#707884"
                  value={otp}
                  onChangeText={setOtp}
                  keyboardType="number-pad"
                  maxLength={6}
                />
              </View>

              <Text style={{ color: '#64384B', fontSize: 13, fontWeight: '600', marginTop: 16 }}>New password</Text>
              <View style={[styles.inputContainer, { marginTop: 6 }]}>
                <MaterialIcons name="lock" size={20} color="#707884" />
                <TextInput 
                  style={styles.input}
                  placeholder="New Password"
                  accessibilityLabel="New password"
                  autoCapitalize="none"
                  autoCorrect={false}
                  autoComplete="new-password"
                  placeholderTextColor="#707884"
                  value={newPassword}
                  onChangeText={setNewPassword}
                  secureTextEntry={!showPassword}
                />
                <Pressable accessibilityRole="button" accessibilityLabel={showPassword ? 'Hide password' : 'Show password'}
                  style={{ minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' }} onPress={() => setShowPassword(!showPassword)}>
                  <MaterialIcons name={showPassword ? "visibility-off" : "visibility"} size={24} color="#707884" />
                </Pressable>
              </View>

              <PasswordGuidance api={api} password={newPassword} confirmation="" loadPolicy={false} />
              <Pressable 
                style={[styles.button, (isLoading || otp.length < 6 || !newPassword) && styles.buttonDisabled]}
                onPress={handleConfirmReset}
                disabled={isLoading || otp.length < 6 || !newPassword}
              >
                {isLoading ? <ActivityIndicator color="#fff" /> : <Text style={styles.buttonText}>RESET PASSWORD</Text>}
              </Pressable>
            </View>
          )}

          {step === 3 && (
            <View style={{ width: '100%', marginTop: 20 }}>
              <Pressable onPress={() => router.replace('/')} style={styles.button}>
                <Text style={styles.buttonText}>RETURN TO LOGIN</Text>
              </Pressable>
            </View>
          )}

        </View>
      </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = learningStyles({
  screen: { flex: 1, backgroundColor: '#FFF8EA' },
  keyboardView: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
  card: { width: '100%', maxWidth: 400, backgroundColor: '#FFFFFF', borderRadius: 28, alignItems: 'center', padding: 28, elevation: 4, position: 'relative' },
  backButton: { position: 'absolute', top: 20, left: 20, padding: 8, zIndex: 10 },
  title: { color: '#17212B', fontSize: 24, fontWeight: '800', marginTop: 14 },
  text: { color: '#66717F', fontSize: 14, lineHeight: 20, textAlign: 'center', marginTop: 10, paddingHorizontal: 10 },
  
  messageBox: { width: '100%', padding: 12, borderRadius: 12, borderWidth: 1, marginTop: 20 },
  messageError: { backgroundColor: '#FEE2E2', borderColor: '#FCA5A5' },
  messageSuccess: { backgroundColor: '#E0F2FE', borderColor: '#BAE6FD' },
  messageText: { textAlign: 'center', fontWeight: 'bold' },
  textError: { color: '#DC2626' },
  textSuccess: { color: '#0284C7' },

  inputContainer: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#F1F5F9', borderRadius: 16, paddingHorizontal: 16, height: 56, borderWidth: 1, borderColor: '#E2E8F0' },
  input: { flex: 1, marginLeft: 12, color: '#1E293B', fontSize: 16 },
  
  button: { marginTop: 24, backgroundColor: '#874723', borderRadius: 24, height: 56, alignItems: 'center', justifyContent: 'center', shadowColor: '#874723', shadowOpacity: 0.3, shadowRadius: 8, shadowOffset: { width: 0, height: 4 }, elevation: 4 },
  buttonDisabled: { backgroundColor: '#94A3B8', shadowOpacity: 0 },
  buttonText: { color: '#FFFFFF', fontSize: 14, fontWeight: '800', letterSpacing: 1 },
}, 'teacher');
