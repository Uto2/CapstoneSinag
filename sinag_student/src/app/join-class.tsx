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
import { useAuth } from '../context/AuthContext';
import api from '../lib/api';

export default function JoinClassScreen() {
  const [inviteCode, setInviteCode] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const router = useRouter();
  const { user, logout, updateTeacher } = useAuth();

  const handleJoinClass = async () => {
    const cleanCode = inviteCode.trim().toUpperCase();
    if (!cleanCode) {
      setErrorMsg('Please enter a 6-character invite code.');
      return;
    }
    if (cleanCode.length < 6) {
      setErrorMsg('Class invite codes must be 6 characters long.');
      return;
    }

    setErrorMsg('');
    setIsLoading(true);
    try {
      await api.post('/classes/join/', { invite_code: cleanCode });
      updateTeacher({ has_class: true });
      router.replace('/(tabs)' as any);
    } catch (error: any) {
      const message =
        error.response?.data?.error ||
        error.response?.data?.detail ||
        'Invalid invite code or already joined.';
      setErrorMsg(message);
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
                  <View style={styles.iconCircle}>
                    <MaterialIcons name="school" size={28} color="#7A304A" />
                  </View>
                </View>

                <View style={styles.heading}>
                  <Text style={styles.title}>Join a Class</Text>
                  <Text style={styles.subtitle}>
                    Hello {user?.first_name || 'Student'}! Ask your teacher for the 6-character
                    invite code to get started.
                  </Text>
                </View>

                <View style={styles.inputContainer}>
                  <MaterialIcons name="vpn-key" size={22} color="#7A304A" />
                  <TextInput
                    style={styles.input}
                    placeholder="e.g. XJ92K1"
                    placeholderTextColor="#A78272"
                    value={inviteCode}
                    onChangeText={(val) => {
                      setInviteCode(val.toUpperCase());
                      if (errorMsg) setErrorMsg('');
                    }}
                    autoCapitalize="characters"
                    autoCorrect={false}
                    maxLength={6}
                  />
                </View>

                {!!errorMsg && (
                  <View
                    style={styles.errorMessage}
                    accessibilityRole="alert"
                    accessibilityLiveRegion="polite"
                  >
                    <MaterialIcons name="info-outline" size={18} color="#9A3B20" />
                    <Text style={styles.errorText}>{errorMsg}</Text>
                  </View>
                )}

                <TouchableOpacity
                  style={[
                    styles.glowingBtn,
                    (isLoading || !inviteCode.trim()) && styles.glowingBtnDisabled,
                  ]}
                  onPress={handleJoinClass}
                  disabled={isLoading || !inviteCode.trim()}
                >
                  {isLoading ? (
                    <ActivityIndicator color="#FFFFFF" size="small" />
                  ) : (
                    <>
                      <Text style={styles.loginButtonText}>JOIN CLASS</Text>
                      <MaterialIcons name="arrow-forward" size={18} color="#FFFFFF" />
                    </>
                  )}
                </TouchableOpacity>

                <TouchableOpacity
                  style={styles.cancelButton}
                  onPress={() => router.replace('/(tabs)' as any)}
                  disabled={isLoading}
                  accessibilityRole="button"
                >
                  <Text style={styles.cancelButtonText}>Skip for now</Text>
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
                  <Text style={styles.cancelButtonText}>Log out</Text>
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
  heading: { alignItems: 'center', marginBottom: 20 },
  title: { color: '#57142B', fontSize: 23, fontWeight: '800', marginBottom: 7 },
  subtitle: { color: '#72584E', fontSize: 14, textAlign: 'center', lineHeight: 20 },
  inputContainer: {
    minHeight: 52,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    borderRadius: 26,
    backgroundColor: '#FFF5DC',
    borderColor: '#E9B83F',
    borderWidth: 1,
    marginTop: 4,
  },
  input: {
    flex: 1,
    minHeight: 49,
    marginLeft: 12,
    color: '#3F3435',
    fontSize: 17,
    fontWeight: '700',
    letterSpacing: 2,
  },
  errorMessage: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 14,
    paddingHorizontal: 14,
    paddingVertical: 11,
    borderRadius: 14,
    backgroundColor: '#FFF0DC',
    borderColor: '#E8B77D',
    borderWidth: 1,
  },
  errorText: { flex: 1, color: '#82341F', fontSize: 13, lineHeight: 18, fontWeight: '600' },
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
