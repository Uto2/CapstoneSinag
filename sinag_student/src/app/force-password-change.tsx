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
import { useAuth } from '../context/AuthContext';

export default function ForcePasswordChangeScreen() {
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  const [isLoading, setIsLoading] = useState(false);
  const [message, setMessage] = useState<{ text: string; type: 'error' | 'success' | '' }>({
    text: '',
    type: '',
  });
  const router = useRouter();
  const { logout } = useAuth();

  const handleUpdate = async () => {
    setMessage({ text: '', type: '' });

    if (!password || !confirmPassword) {
      setMessage({ text: 'Please fill in both password fields.', type: 'error' });
      return;
    }
    if (password !== confirmPassword) {
      setMessage({ text: "Passwords don't match!", type: 'error' });
      return;
    }
    if (password.length < 6) {
      setMessage({ text: 'Password must be at least 6 characters.', type: 'error' });
      return;
    }

    setIsLoading(true);
    try {
      await api.post('/auth/change-password/', { new_password: password });
      setMessage({ text: 'Password successfully updated! Logging you in...', type: 'success' });

      // Navigate strictly to the root layout FIRST before clearing state
      setTimeout(async () => {
        // First completely log the user out so the stale token is gone
        await logout();
        // Then manually push them to the login screen
        router.replace('/sign-in');
      }, 1500);
    } catch {
      setMessage({ text: 'Failed to update password. Please try again.', type: 'error' });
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
                <View style={styles.heading}>
                  <Text style={styles.title}>Welcome to SINAG!</Text>
                  <Text style={styles.subtitle}>
                    Please secure your account with a new password.
                  </Text>
                </View>

                <View style={styles.inputContainer}>
                  <MaterialIcons name="lock-outline" size={22} color="#7A304A" />
                  <TextInput
                    style={styles.input}
                    placeholder="New Password"
                    placeholderTextColor="#A78272"
                    value={password}
                    onChangeText={(value) => {
                      setPassword(value);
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

                <View style={[styles.inputContainer, styles.passwordContainer]}>
                  <MaterialIcons name="verified-user" size={22} color="#7A304A" />
                  <TextInput
                    style={styles.input}
                    placeholder="Confirm New Password"
                    placeholderTextColor="#A78272"
                    value={confirmPassword}
                    onChangeText={(value) => {
                      setConfirmPassword(value);
                      if (message.type === 'error') setMessage({ text: '', type: '' });
                    }}
                    secureTextEntry={!showConfirmPassword}
                    autoCapitalize="none"
                  />
                  <TouchableOpacity
                    accessibilityLabel={
                      showConfirmPassword ? 'Hide confirm password' : 'Show confirm password'
                    }
                    accessibilityRole="button"
                    onPress={() => setShowConfirmPassword(!showConfirmPassword)}
                    style={styles.eyeButton}
                  >
                    <MaterialIcons
                      name={showConfirmPassword ? 'visibility-off' : 'visibility'}
                      size={22}
                      color="#7A304A"
                    />
                  </TouchableOpacity>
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

                <TouchableOpacity
                  style={[
                    styles.glowingBtn,
                    (isLoading || !password || !confirmPassword) && styles.glowingBtnDisabled,
                  ]}
                  onPress={handleUpdate}
                  disabled={isLoading || !password || !confirmPassword}
                >
                  {isLoading ? (
                    <ActivityIndicator color="#FFFFFF" size="small" />
                  ) : (
                    <>
                      <Text style={styles.loginButtonText}>UPDATE SECURITY</Text>
                      <MaterialIcons name="arrow-forward" size={18} color="#FFFFFF" />
                    </>
                  )}
                </TouchableOpacity>

                <TouchableOpacity
                  style={styles.cancelButton}
                  onPress={async () => {
                    await logout();
                    router.replace('/sign-in');
                  }}
                  disabled={isLoading}
                >
                  <MaterialIcons name="logout" size={16} color="#7A1938" />
                  <Text style={styles.cancelButtonText}>Cancel & Sign Out</Text>
                </TouchableOpacity>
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
  heading: { alignItems: 'center', marginBottom: 24 },
  title: { color: '#57142B', fontSize: 23, fontWeight: '800', marginBottom: 7 },
  subtitle: { color: '#72584E', fontSize: 15, textAlign: 'center' },
  inputContainer: {
    minHeight: 52,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    borderRadius: 26,
    backgroundColor: '#FFF5DC',
    borderColor: '#E9B83F',
    borderWidth: 1,
    marginTop: 8,
  },
  passwordContainer: { marginTop: 16 },
  input: { flex: 1, minHeight: 49, marginLeft: 12, color: '#3F3435', fontSize: 16 },
  eyeButton: { padding: 8 },
  alertBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 14,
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
    marginTop: 22,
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
