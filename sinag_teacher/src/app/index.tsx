import { FontAwesome, MaterialIcons } from '@expo/vector-icons';
import axios from 'axios';
import { Link, useRouter } from 'expo-router';
import React, { useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  SafeAreaView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useAuth } from '../context/AuthContext';
import api from '../lib/api';

export default function TeacherLoginScreen() {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const { login } = useAuth();
  const router = useRouter();

  const handleLogin = async () => {
    if (!username.trim() || !password) {
      Alert.alert('Missing details', 'Please enter your username and password.');
      return;
    }

    setIsLoading(true);
    try {
      const response = await api.post('/auth/login/', {
        username: username.trim(),
        password,
      });
      const signedInTeacher = await login(response.data.access, response.data.refresh);
      router.replace(signedInTeacher.is_first_login ? '/change-password' : '/dashboard');
    } catch (error: unknown) {
      const message = axios.isAxiosError(error)
        ? error.response?.data?.detail || 'Invalid username or password.'
        : error instanceof Error ? error.message : 'Unable to sign in right now.';
      Alert.alert('Login failed', message);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <SafeAreaView style={styles.screen}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={styles.center}
      >
        <View style={[styles.orb, styles.blueOrb]} />
        <View style={[styles.orb, styles.yellowOrb]} />

        <View style={styles.content}>
          <View style={styles.brand}>
            <View style={styles.logo}>
              <MaterialIcons name="school" size={66} color="#0061A5" />
            </View>
            <Text style={styles.brandName}>SINAG</Text>
            <Text style={styles.portal}>TEACHER PORTAL</Text>
          </View>

          <View style={styles.card}>
            <Text style={styles.title}>Welcome Back, Teacher!</Text>
            <Text style={styles.subtitle}>Sign in to guide your learners' math journey.</Text>

            <View style={styles.inputRow}>
              <MaterialIcons name="person-outline" size={22} color="#707884" />
              <TextInput
                autoCapitalize="none"
                autoComplete="username"
                onChangeText={setUsername}
                onSubmitEditing={() => undefined}
                placeholder="Username"
                placeholderTextColor="#9AA4B2"
                style={styles.input}
                value={username}
              />
            </View>

            <View style={styles.inputRow}>
              <MaterialIcons name="lock-outline" size={22} color="#707884" />
              <TextInput
                autoComplete="password"
                onChangeText={setPassword}
                onSubmitEditing={handleLogin}
                placeholder="Password"
                placeholderTextColor="#9AA4B2"
                secureTextEntry={!showPassword}
                style={styles.input}
                value={password}
              />
              <Pressable hitSlop={10} onPress={() => setShowPassword((value) => !value)}>
                <MaterialIcons name={showPassword ? 'visibility-off' : 'visibility'} size={22} color="#707884" />
              </Pressable>
            </View>

            <Link href="/forgot-password" asChild>
              <Pressable style={styles.forgot}><Text style={styles.forgotText}>Forgot Password?</Text></Pressable>
            </Link>

            <Pressable disabled={isLoading} onPress={handleLogin} style={({ pressed }) => [styles.loginButton, pressed && styles.pressed]}>
              {isLoading ? <ActivityIndicator color="#FFFFFF" /> : (
                <View style={styles.buttonContent}>
                  <Text style={styles.loginText}>LOG IN</Text>
                  <MaterialIcons name="arrow-forward" size={19} color="#FFFFFF" />
                </View>
              )}
            </Pressable>

            <View style={styles.dividerRow}>
              <View style={styles.divider} /><Text style={styles.or}>OR</Text><View style={styles.divider} />
            </View>

            <Pressable onPress={() => Alert.alert('Coming soon', 'Google sign-in is not connected yet.')} style={styles.googleButton}>
              <FontAwesome name="google" size={18} color="#0061A5" />
              <Text style={styles.googleText}>Sign In with Google</Text>
            </Pressable>
          </View>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#F7FAFC' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  orb: { position: 'absolute', width: 320, height: 320, borderRadius: 160, opacity: 0.5 },
  blueOrb: { backgroundColor: '#D6EBFF', top: -100, left: -110 },
  yellowOrb: { backgroundColor: '#FFF0BE', bottom: -110, right: -100 },
  content: { width: '100%', maxWidth: 420, paddingHorizontal: 24 },
  brand: { alignItems: 'center', marginBottom: 24 },
  logo: { width: 116, height: 116, borderRadius: 58, alignItems: 'center', justifyContent: 'center', backgroundColor: '#FFFFFF', elevation: 3, shadowColor: '#0061A5', shadowOpacity: 0.12, shadowRadius: 14 },
  brandName: { color: '#0061A5', fontSize: 30, fontWeight: '800', letterSpacing: 4, marginTop: 12 },
  portal: { color: '#6B7787', fontSize: 11, fontWeight: '700', letterSpacing: 2, marginTop: 2 },
  card: { backgroundColor: 'rgba(255,255,255,0.94)', borderRadius: 28, borderWidth: 1, borderColor: '#FFFFFF', padding: 24, elevation: 5, shadowColor: '#0061A5', shadowOpacity: 0.12, shadowRadius: 24, shadowOffset: { width: 0, height: 8 } },
  title: { color: '#17212B', fontSize: 21, fontWeight: '800', textAlign: 'center' },
  subtitle: { color: '#66717F', fontSize: 14, lineHeight: 20, textAlign: 'center', marginTop: 6, marginBottom: 20 },
  inputRow: { minHeight: 54, borderRadius: 27, backgroundColor: '#EDF1F5', flexDirection: 'row', alignItems: 'center', paddingHorizontal: 17, marginTop: 12 },
  input: { color: '#17212B', flex: 1, fontSize: 16, marginLeft: 11, paddingVertical: 12 },
  forgot: { alignSelf: 'flex-end', paddingVertical: 12, paddingHorizontal: 4 },
  forgotText: { color: '#0061A5', fontSize: 13, fontWeight: '700' },
  loginButton: { minHeight: 54, borderRadius: 27, backgroundColor: '#0061A5', alignItems: 'center', justifyContent: 'center', elevation: 7, shadowColor: '#0099FF', shadowOpacity: 0.45, shadowRadius: 10, shadowOffset: { width: 0, height: 4 } },
  pressed: { opacity: 0.86 },
  buttonContent: { flexDirection: 'row', alignItems: 'center', gap: 9 },
  loginText: { color: '#FFFFFF', fontSize: 14, fontWeight: '800', letterSpacing: 1.5 },
  dividerRow: { flexDirection: 'row', alignItems: 'center', marginVertical: 20 },
  divider: { flex: 1, height: 1, backgroundColor: '#DEE3EA' },
  or: { color: '#707884', fontSize: 12, fontWeight: '700', marginHorizontal: 12 },
  googleButton: { minHeight: 50, borderRadius: 25, borderWidth: 2, borderColor: '#0061A5', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 11 },
  googleText: { color: '#0061A5', fontSize: 14, fontWeight: '700' },
});
