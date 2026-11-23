import React, { useEffect, useState } from 'react';
import { View, Text, TextInput, TouchableOpacity, Image, ImageBackground, StyleSheet, KeyboardAvoidingView, Platform, ActivityIndicator } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { MaterialIcons } from '@expo/vector-icons';
import { Link } from 'expo-router';
import * as SecureStore from '../lib/authStorage';
import api from '../lib/api';
import { loginErrorMessage } from '../../../sinag_shared/loginError';
import { useAuth } from '../context/AuthContext';

export default function LoginScreen() {
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [loginError, setLoginError] = useState('');
  const { login } = useAuth();

  useEffect(() => {
    SecureStore.getItemAsync('remembered_identifier').then((savedIdentifier) => {
      if (savedIdentifier) {
        setIdentifier(savedIdentifier);
        setRememberMe(true);
      }
    }).catch(() => undefined);
  }, []);

  const handleLogin = async () => {
    if (!identifier.trim() || !password) {
      setLoginError('Enter your ID, username or email and password to continue.');
      return;
    }

    setLoginError('');
    setIsLoading(true);
    try {
      const response = await api.post('/auth/login/', {
        username: identifier.trim(),
        password: password
      });

      const { access, refresh } = response.data;
      if (rememberMe) {
        await SecureStore.setItemAsync('remembered_identifier', identifier.trim());
      } else {
        await SecureStore.deleteItemAsync('remembered_identifier');
      }
      await login(access, refresh);
      // The root layout opens the Student or Teacher area from the token role.
    } catch (error: any) {
      setLoginError(loginErrorMessage(error.response?.status));
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <ImageBackground source={require('../../assets/images/sinag-splash-background.png')} resizeMode="cover" style={styles.background}>
      <View pointerEvents="none" style={styles.backgroundTint} />
      <SafeAreaView style={styles.safeArea}>
        <KeyboardAvoidingView style={styles.keyboardArea} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
          <View style={styles.content}>
            <View style={styles.sunGlowTop} />
            <View style={styles.sunGlowBottom} />
            <View style={styles.main}>
              <View style={styles.glassPanel}>
                <View style={styles.heading}>
                  <View style={{ maxWidth: '100%', flexDirection: 'row', alignItems: 'center', gap: 2, marginBottom: 7 }}>
                    <Image source={require('../../../sinag_shared/assets/sinag-symbol.png')} style={{ width: 32, height: 32 }} resizeMode="contain" accessibilityLabel="SINAG" />
                    <Text style={[styles.title, { flexShrink: 1, textAlign: 'center', marginBottom: 0 }]}>Welcome Back!</Text>
                    <View style={{ width: 32 }} accessibilityElementsHidden importantForAccessibility="no-hide-descendants" />
                  </View>
                  <Text style={styles.subtitle}>Sign in to continue your learning journey.</Text>
                </View>

                <Text style={styles.fieldLabel}>Sign-in identifier</Text>
                <View style={styles.inputContainer}>
                  <MaterialIcons name="badge" size={22} color="#7A304A" />
                  <TextInput style={styles.input} accessibilityLabel="Sign-in identifier" placeholder="LRN" placeholderTextColor="#A78272"
                    value={identifier}
                    onChangeText={(value) => {
                      setIdentifier(value);
                      setLoginError('');
                    }}
                    autoCapitalize="none" autoCorrect={false} keyboardType="default" autoComplete="username" />
                </View>
                <Text style={[styles.fieldLabel, { marginTop: 14 }]}>Password</Text>
                <View style={styles.inputContainer}>
                  <MaterialIcons name="lock-outline" size={22} color="#7A304A" />
                  <TextInput style={styles.input} accessibilityLabel="Password" autoComplete="current-password" placeholder="Password" autoCapitalize="none" autoCorrect={false} placeholderTextColor="#A78272" secureTextEntry={!showPassword} value={password}
                    onChangeText={(value) => { setPassword(value); setLoginError(''); }} />
                  <TouchableOpacity accessibilityLabel={showPassword ? "Hide password" : "Show password"} accessibilityRole="button" onPress={() => setShowPassword(!showPassword)} style={styles.eyeButton}>
                    <MaterialIcons name={showPassword ? 'visibility-off' : 'visibility'} size={22} color="#7A304A" />
                  </TouchableOpacity>
                </View>

                {!!loginError && <View style={styles.errorMessage} accessibilityRole="alert" accessibilityLiveRegion="polite">
                  <MaterialIcons name="info-outline" size={18} color="#9A3B20" />
                  <Text style={styles.errorText}>{loginError}</Text>
                </View>}

                <View style={styles.optionsRow}>
                  <TouchableOpacity style={styles.rememberOption} onPress={() => setRememberMe((current) => !current)} accessibilityRole="checkbox" accessibilityState={{ checked: rememberMe }}>
                    <View style={[styles.checkbox, rememberMe && styles.checkboxChecked]}>{rememberMe && <MaterialIcons name="check" size={15} color="#FFFFFF" />}</View>
                    <Text style={styles.rememberText}>Remember me</Text>
                  </TouchableOpacity>
                  <Link href="/forgot-password" asChild><TouchableOpacity><Text style={styles.forgotText}>Forgot Password?</Text></TouchableOpacity></Link>
                </View>

                <TouchableOpacity style={styles.glowingBtn} onPress={handleLogin} disabled={isLoading}>
                  {isLoading ? <ActivityIndicator color="#FFFFFF" size="small" /> : <>
                    <Text style={styles.loginButtonText}>LOG IN</Text>
                    <MaterialIcons name="arrow-forward" size={18} color="#FFFFFF" />
                  </>}
                </TouchableOpacity>
              </View>
            </View>
          </View>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </ImageBackground>
  );
}

const styles = StyleSheet.create({
  background: { flex: 1 },
  backgroundTint: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, backgroundColor: 'rgba(255, 249, 237, 0.26)' },
  safeArea: { flex: 1, backgroundColor: 'transparent' },
  keyboardArea: { flex: 1 },
  content: { flex: 1, justifyContent: 'center', paddingHorizontal: 28, paddingVertical: 20 },
  sunGlowTop: { position: 'absolute', top: -130, left: -120, width: 330, height: 330, borderRadius: 165, backgroundColor: 'rgba(255, 255, 255, 0.28)' },
  sunGlowBottom: { position: 'absolute', bottom: -150, right: -110, width: 310, height: 310, borderRadius: 155, backgroundColor: 'rgba(255, 207, 130, 0.16)' },
  main: { width: '100%', maxWidth: 350, alignSelf: 'center', alignItems: 'center' },
  logo: { width: 112, height: 84, marginBottom: 12 },
  brandName: { color: '#25242A', fontSize: 36, fontWeight: '900', letterSpacing: -2, marginBottom: 18 },
  glassPanel: { width: '100%', paddingHorizontal: 22, paddingVertical: 24, borderRadius: 24, backgroundColor: 'rgba(255, 250, 237, 0.96)', borderColor: 'rgba(255, 255, 255, 0.72)', borderWidth: 1, shadowColor: '#7A304A', shadowOffset: { width: 0, height: 8 }, shadowOpacity: 0.16, shadowRadius: 24, elevation: 4 },
  heading: { alignItems: 'center', marginBottom: 8 },
  title: { color: '#57142B', fontSize: 23, fontWeight: '800', marginBottom: 7 },
  subtitle: { color: '#72584E', fontSize: 15, textAlign: 'center' },
  inputContainer: { minHeight: 52, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, borderRadius: 26, backgroundColor: '#FFF5DC', borderColor: '#E9B83F', borderWidth: 1, marginTop: 8 },
  passwordContainer: { marginTop: 16 },
  input: { flex: 1, minHeight: 49, marginLeft: 12, color: '#3F3435', fontSize: 16 },
  fieldLabel: { color: '#64384B', fontSize: 13, fontWeight: '600', marginTop: 4 },
  eyeButton: { padding: 8 },
  errorMessage: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 14, paddingHorizontal: 14, paddingVertical: 11, borderRadius: 14, backgroundColor: '#FFF0DC', borderColor: '#E8B77D', borderWidth: 1 },
  errorText: { flex: 1, color: '#82341F', fontSize: 13, lineHeight: 18, fontWeight: '600' },
  optionsRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 6, paddingHorizontal: 8, marginTop: 19 },
  rememberOption: { flexDirection: 'row', alignItems: 'center' },
  checkbox: { width: 22, height: 22, borderRadius: 7, borderWidth: 2, borderColor: '#D29A19', backgroundColor: '#FFF9E8', alignItems: 'center', justifyContent: 'center' },
  checkboxChecked: { backgroundColor: '#F4A91E', borderColor: '#F4A91E' },
  rememberText: { color: '#6C493F', fontSize: 13, fontWeight: '600', marginLeft: 8 },
  forgotText: { color: '#7A1938', fontSize: 13, fontWeight: '800' },
  glowingBtn: { minHeight: 53, marginTop: 22, borderRadius: 27, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, backgroundColor: '#D88956', borderColor: '#E7AA7A', borderWidth: 1, shadowColor: '#A75F3D', shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.2, shadowRadius: 12, elevation: 8 },
  loginButtonText: { color: '#FFFFFF', fontSize: 14, fontWeight: '800', letterSpacing: 1.1 },
});
