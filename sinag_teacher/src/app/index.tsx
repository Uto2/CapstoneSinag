import { learningStyles, AppAlert as Alert, MobileScreen as SafeAreaView } from '../../../sinag_shared/mobileUI';
import { MaterialIcons } from '@expo/vector-icons';
import axios from 'axios';
import { Link, useRouter } from 'expo-router';
import React, { useState } from 'react';
import {
  ActivityIndicator,
  Image,
  ScrollView,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useAuth } from '../context/AuthContext';
import api from '../lib/api';
import { loginErrorMessage } from '../../../sinag_shared/loginError';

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
        ? loginErrorMessage(error.response?.status)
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

        <ScrollView style={{ width: '100%', flex: 1 }} contentContainerStyle={{ flexGrow: 1, alignItems: 'center', justifyContent: 'center', paddingVertical: 20 }} keyboardShouldPersistTaps="handled"><View style={styles.content}>
          <View style={styles.brand}>
            <View style={styles.logo}>
              <Image
                source={require('../../assets/images/sinag-icon-emblem.png')}
                style={{ width: 92, height: 92, borderRadius: 20 }}
                resizeMode="contain"
                accessibilityLabel="SINAG Logo"
              />
            </View>
            <Text style={styles.brandName}>SINAG</Text>
            <Text style={styles.portal}>TEACHER PORTAL</Text>
          </View>

          <View style={styles.card}>
            <Text style={styles.title}>Welcome Back, Teacher!</Text>
            <Text style={styles.subtitle}>Sign in to guide your learners' math journey.</Text>

            <Text style={{ fontSize: 13, fontWeight: '600', color: '#64384B', marginTop: 12 }}>Teacher ID, username or email</Text>
            <View style={styles.inputRow}>
              <MaterialIcons name="person-outline" size={22} color="#707884" />
              <TextInput
                autoCapitalize="none"
                autoComplete="username"
                onChangeText={setUsername}
                onSubmitEditing={() => undefined}
                placeholder="Teacher ID, username or email"
                placeholderTextColor="#9AA4B2"
                style={styles.input}
                value={username}
              />
            </View>

            <Text style={{ fontSize: 13, fontWeight: '600', color: '#64384B', marginTop: 12 }}>Password</Text>
            <View style={styles.inputRow}>
              <MaterialIcons name="lock-outline" size={22} color="#707884" />
              <TextInput
                autoComplete="password"
                autoCapitalize="none"
                autoCorrect={false}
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

          </View>
        </View>
      </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = learningStyles({
  screen: { flex: 1, backgroundColor: '#FFF8EA' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', overflow: 'visible' },
  orb: { position: 'absolute', width: 320, height: 320, borderRadius: 160, opacity: 0.5 },
  blueOrb: { backgroundColor: '#FBEAC6', top: -100, left: -110 },
  yellowOrb: { backgroundColor: '#FFF0BE', bottom: -110, right: -100 },
  content: { width: '100%', maxWidth: 420, paddingHorizontal: 24 },
  brand: { alignItems: 'center', marginBottom: 24 },
  logo: { width: 96, height: 96, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: 'transparent', elevation: 4, shadowColor: '#874723', shadowOpacity: 0.18, shadowRadius: 14 },
  brandName: { color: '#874723', fontSize: 30, fontWeight: '800', letterSpacing: 4, marginTop: 12 },
  portal: { color: '#6B7787', fontSize: 11, fontWeight: '700', letterSpacing: 2, marginTop: 2 },
  card: { backgroundColor: 'rgba(255,255,255,0.94)', borderRadius: 28, borderWidth: 1, borderColor: '#FFFFFF', padding: 24, elevation: 5, shadowColor: '#874723', shadowOpacity: 0.12, shadowRadius: 24, shadowOffset: { width: 0, height: 8 } },
  title: { color: '#17212B', fontSize: 21, fontWeight: '800', textAlign: 'center' },
  subtitle: { color: '#66717F', fontSize: 14, lineHeight: 20, textAlign: 'center', marginTop: 6, marginBottom: 20 },
  inputRow: { minHeight: 54, borderRadius: 27, backgroundColor: '#EDF1F5', flexDirection: 'row', alignItems: 'center', paddingHorizontal: 17, marginTop: 12 },
  input: { color: '#17212B', flex: 1, fontSize: 16, marginLeft: 11, paddingVertical: 12 },
  forgot: { alignSelf: 'flex-end', paddingVertical: 12, paddingHorizontal: 4 },
  forgotText: { color: '#874723', fontSize: 13, fontWeight: '700' },
  loginButton: { minHeight: 54, borderRadius: 27, backgroundColor: '#8C4A27', alignItems: 'center', justifyContent: 'center', elevation: 6, shadowColor: '#8C4A27', shadowOpacity: 0.28, shadowRadius: 10, shadowOffset: { width: 0, height: 4 } },
  pressed: { opacity: 0.86 },
  buttonContent: { flexDirection: 'row', alignItems: 'center', gap: 9 },
  loginText: { color: '#FFFFFF', fontSize: 14, fontWeight: '800', letterSpacing: 1.5 },
}, 'teacher');
