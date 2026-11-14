import React, { useState } from 'react';
import {
  ActivityIndicator,
  Image,
  ImageBackground,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { MaterialIcons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import api from '../lib/api';
import PasswordGuidance from '../../../sinag_shared/PasswordGuidance';

export default function ForgotPasswordScreen() {
  const router = useRouter();

  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [isLoading, setIsLoading] = useState(false);
  const [message, setMessage] = useState<{ text: string; type: 'error' | 'success' | '' }>({
    text: '',
    type: '',
  });

  const [email, setEmail] = useState('');
  const [otp, setOtp] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const handleRequestOTP = async () => {
    setMessage({ text: '', type: '' });
    if (!email.trim()) {
      setMessage({ text: 'Please enter your registered email address.', type: 'error' });
      return;
    }

    setIsLoading(true);
    try {
      const res = await api.post('/auth/request-password-reset/', {
        email: email.trim(),
        role: 'mobile',
      });
      setMessage({ text: res.data.message || 'Verification code sent to your email.', type: 'success' });
      setStep(2);
    } catch (error: any) {
      setMessage({
        text: error.response?.data?.error || error.response?.data?.detail || 'Failed to request code. Check your email.',
        type: 'error',
      });
    } finally {
      setIsLoading(false);
    }
  };

  const handleConfirmReset = async () => {
    setMessage({ text: '', type: '' });
    if (otp.trim().length < 6) {
      setMessage({ text: 'Please enter the complete 6-digit code.', type: 'error' });
      return;
    }
    if (!newPassword) {
      setMessage({ text: 'Enter a new password.', type: 'error' });
      return;
    }

    setIsLoading(true);
    try {
      const res = await api.post('/auth/confirm-password-reset/', {
        email: email.trim(),
        role: 'mobile',
        otp: otp.trim(),
        new_password: newPassword,
      });
      setMessage({ text: res.data.message || 'Password successfully reset!', type: 'success' });
      setStep(3);
    } catch (error: any) {
      setMessage({
        text: error.response?.data?.error || error.response?.data?.detail || 'Invalid code or request expired.',
        type: 'error',
      });
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <ImageBackground
      source={require('../../assets/images/sinag-splash-background.png')}
      resizeMode="cover"
      style={styles.background}
    >
      <View pointerEvents="none" style={styles.backgroundTint} />
      <SafeAreaView style={styles.safeArea}>
        <KeyboardAvoidingView
          style={styles.keyboardArea}
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        >
          <ScrollView
            contentContainerStyle={styles.content}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          >
            <View style={styles.sunGlowTop} />
            <View style={styles.sunGlowBottom} />
            <View style={styles.main}>
              <Image
                source={require('../../assets/images/sinag-logo.png')}
                style={styles.logo}
                resizeMode="contain"
              />
              <View style={styles.glassPanel}>
                <View style={styles.badgeWrapper}>
                  <View
                    style={[
                      styles.iconCircle,
                      step === 3 && styles.iconCircleSuccess,
                    ]}
                  >
                    <MaterialIcons
                      name={
                        step === 1
                          ? 'mark-email-read'
                          : step === 2
                          ? 'lock-reset'
                          : 'check-circle'
                      }
                      size={28}
                      color={step === 3 ? '#1E6F43' : '#7A304A'}
                    />
                  </View>
                </View>

                <View style={styles.heading}>
                  <Text style={styles.title}>
                    {step === 1
                      ? 'Forgot Password?'
                      : step === 2
                      ? 'Enter Security Code'
                      : 'Password Reset!'}
                  </Text>
                  <Text style={styles.subtitle}>
                    {step === 1
                      ? "Enter your registered email and we'll send you a 6-digit verification code."
                      : step === 2
                      ? `Enter the 6-digit code sent to ${email} and your new password.`
                      : 'Your password has been successfully updated. You can now sign in with your new credentials.'}
                  </Text>
                </View>

                {!!message.text && (
                  <View
                    style={[
                      styles.alertBanner,
                      message.type === 'success' ? styles.successBanner : styles.errorBanner,
                    ]}
                    accessibilityRole="alert"
                    accessibilityLiveRegion="polite"
                  >
                    <MaterialIcons
                      name={message.type === 'success' ? 'check-circle-outline' : 'info-outline'}
                      size={18}
                      color={message.type === 'success' ? '#1E6F43' : '#9A3B20'}
                    />
                    <Text
                      style={[
                        styles.alertText,
                        message.type === 'success' ? styles.successText : styles.errorText,
                      ]}
                    >
                      {message.text}
                    </Text>
                  </View>
                )}

                {step === 1 && (
                  <View style={styles.formSection}>
                    <View style={styles.inputContainer}>
                      <MaterialIcons name="email" size={22} color="#7A304A" />
                      <TextInput
                        style={styles.input}
                        placeholder="Enter your email"
                        placeholderTextColor="#A78272"
                        value={email}
                        onChangeText={(val) => {
                          setEmail(val);
                          if (message.type === 'error') setMessage({ text: '', type: '' });
                        }}
                        keyboardType="email-address"
                        autoCapitalize="none"
                        autoComplete="email"
                      />
                    </View>

                    <TouchableOpacity
                      style={[
                        styles.glowingBtn,
                        (isLoading || !email.trim()) && styles.glowingBtnDisabled,
                      ]}
                      onPress={handleRequestOTP}
                      disabled={isLoading || !email.trim()}
                    >
                      {isLoading ? (
                        <ActivityIndicator color="#FFFFFF" size="small" />
                      ) : (
                        <>
                          <Text style={styles.loginButtonText}>SEND CODE</Text>
                          <MaterialIcons name="arrow-forward" size={18} color="#FFFFFF" />
                        </>
                      )}
                    </TouchableOpacity>
                  </View>
                )}

                {step === 2 && (
                  <View style={styles.formSection}>
                    <View style={styles.inputContainer}>
                      <MaterialIcons name="pin" size={22} color="#7A304A" />
                      <TextInput
                        style={[styles.input, styles.otpInput]}
                        placeholder="123456"
                        placeholderTextColor="#A78272"
                        value={otp}
                        onChangeText={(val) => {
                          setOtp(val);
                          if (message.type === 'error') setMessage({ text: '', type: '' });
                        }}
                        keyboardType="number-pad"
                        maxLength={6}
                      />
                    </View>

                    <Text style={{ color: '#64384B', fontSize: 13, fontWeight: '600', marginTop: 16 }}>New password</Text>
                    <View style={[styles.inputContainer, { marginTop: 6 }]}>
                      <MaterialIcons name="lock-outline" size={22} color="#7A304A" />
                      <TextInput
                        style={styles.input}
                        placeholder="New Password"
                        accessibilityLabel="New password"
                        autoCorrect={false}
                        autoComplete="new-password"
                        placeholderTextColor="#A78272"
                        value={newPassword}
                        onChangeText={(val) => {
                          setNewPassword(val);
                          if (message.type === 'error') setMessage({ text: '', type: '' });
                        }}
                        secureTextEntry={!showPassword}
                        autoCapitalize="none"
                      />
                      <TouchableOpacity
                        accessibilityLabel={showPassword ? 'Hide password' : 'Show password'}
                        accessibilityRole="button"
                        onPress={() => setShowPassword(!showPassword)}
                        style={styles.eyeButton}
                      >
                        <MaterialIcons
                          name={showPassword ? 'visibility-off' : 'visibility'}
                          size={22}
                          color="#7A304A"
                        />
                      </TouchableOpacity>
                    </View>

                    <PasswordGuidance api={api} password={newPassword} confirmation="" loadPolicy={false} />
                    <TouchableOpacity
                      style={[
                        styles.glowingBtn,
                        (isLoading || otp.trim().length < 6 || !newPassword) &&
                          styles.glowingBtnDisabled,
                      ]}
                      onPress={handleConfirmReset}
                      disabled={isLoading || otp.trim().length < 6 || !newPassword}
                    >
                      {isLoading ? (
                        <ActivityIndicator color="#FFFFFF" size="small" />
                      ) : (
                        <>
                          <Text style={styles.loginButtonText}>RESET PASSWORD</Text>
                          <MaterialIcons name="arrow-forward" size={18} color="#FFFFFF" />
                        </>
                      )}
                    </TouchableOpacity>
                  </View>
                )}

                {step === 3 && (
                  <View style={styles.formSection}>
                    <TouchableOpacity
                      style={styles.glowingBtn}
                      onPress={() => router.replace('/sign-in')}
                    >
                      <Text style={styles.loginButtonText}>RETURN TO LOGIN</Text>
                      <MaterialIcons name="arrow-forward" size={18} color="#FFFFFF" />
                    </TouchableOpacity>
                  </View>
                )}

                {step !== 3 && (
                  <TouchableOpacity
                    style={styles.cancelButton}
                    onPress={() => router.replace('/sign-in')}
                    disabled={isLoading}
                  >
                    <MaterialIcons name="arrow-back" size={16} color="#7A1938" />
                    <Text style={styles.cancelButtonText}>Back to Sign In</Text>
                  </TouchableOpacity>
                )}
              </View>
            </View>
          </ScrollView>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </ImageBackground>
  );
}

const styles = StyleSheet.create({
  background: { flex: 1 },
  backgroundTint: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: 'rgba(255, 249, 237, 0.26)',
  },
  safeArea: { flex: 1, backgroundColor: 'transparent' },
  keyboardArea: { flex: 1 },
  content: { flexGrow: 1, justifyContent: 'center', paddingHorizontal: 24, paddingVertical: 28 },
  sunGlowTop: {
    position: 'absolute',
    top: -130,
    left: -120,
    width: 330,
    height: 330,
    borderRadius: 165,
    backgroundColor: 'rgba(255, 255, 255, 0.28)',
  },
  sunGlowBottom: {
    position: 'absolute',
    bottom: -150,
    right: -110,
    width: 310,
    height: 310,
    borderRadius: 155,
    backgroundColor: 'rgba(255, 207, 130, 0.16)',
  },
  main: { width: '100%', maxWidth: 400, alignSelf: 'center', alignItems: 'center' },
  logo: { width: 170, height: 145, marginBottom: 18 },
  glassPanel: {
    width: '100%',
    padding: 24,
    borderRadius: 24,
    backgroundColor: 'rgba(255, 250, 237, 0.96)',
    borderColor: 'rgba(255, 255, 255, 0.72)',
    borderWidth: 1,
    shadowColor: '#7A304A',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.16,
    shadowRadius: 24,
    elevation: 4,
  },
  badgeWrapper: {
    alignItems: 'center',
    marginBottom: 10,
  },
  iconCircle: {
    width: 54,
    height: 54,
    borderRadius: 27,
    backgroundColor: '#FFE8A8',
    borderColor: '#E9B83F',
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconCircleSuccess: {
    backgroundColor: '#E9F9F0',
    borderColor: '#8ED6AE',
  },
  heading: { alignItems: 'center', marginBottom: 20 },
  title: { color: '#57142B', fontSize: 23, fontWeight: '800', marginBottom: 7, textAlign: 'center' },
  subtitle: { color: '#72584E', fontSize: 14, textAlign: 'center', lineHeight: 20 },
  formSection: { width: '100%' },
  inputContainer: {
    minHeight: 52,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    borderRadius: 26,
    backgroundColor: '#FFF5DC',
    borderColor: '#E9B83F',
    borderWidth: 1,
    marginTop: 6,
  },
  passwordContainer: { marginTop: 14 },
  input: {
    flex: 1,
    minHeight: 49,
    marginLeft: 12,
    color: '#3F3435',
    fontSize: 16,
  },
  otpInput: {
    fontSize: 18,
    fontWeight: '700',
    letterSpacing: 4,
  },
  eyeButton: { minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  alertBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 14,
    paddingHorizontal: 14,
    paddingVertical: 11,
    borderRadius: 14,
    borderWidth: 1,
  },
  errorBanner: {
    backgroundColor: '#FFF0DC',
    borderColor: '#E8B77D',
  },
  successBanner: {
    backgroundColor: '#E9F9F0',
    borderColor: '#8ED6AE',
  },
  alertText: { flex: 1, fontSize: 13, lineHeight: 18, fontWeight: '600' },
  errorText: { color: '#82341F' },
  successText: { color: '#1E6F43' },
  glowingBtn: {
    minHeight: 53,
    marginTop: 20,
    borderRadius: 27,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: '#D88956',
    borderColor: '#E7AA7A',
    borderWidth: 1,
    shadowColor: '#A75F3D',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.2,
    shadowRadius: 12,
    elevation: 8,
  },
  glowingBtnDisabled: {
    opacity: 0.55,
  },
  loginButtonText: { color: '#FFFFFF', fontSize: 14, fontWeight: '800', letterSpacing: 1.1 },
  cancelButton: {
    marginTop: 16,
    paddingVertical: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  cancelButtonText: {
    color: '#7A1938',
    fontSize: 13,
    fontWeight: '800',
  },
});
