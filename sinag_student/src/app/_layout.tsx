import { Stack, useRouter, useSegments } from 'expo-router';
import { AuthProvider, useAuth } from '../context/AuthContext';
import { useEffect, useState } from 'react';
import AppSplash from '../components/AppSplash';
import { StyleSheet, View } from 'react-native';
import NetInfo from '@react-native-community/netinfo';
import { syncQueue } from '../lib/offlineSync';
import api from '../lib/api';

function RootLayoutNav() {
  const { user, isLoading } = useAuth();
  const segments = useSegments();
  const router = useRouter();
  const [splashTimeElapsed, setSplashTimeElapsed] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => setSplashTimeElapsed(true), 1200);
    return () => clearTimeout(timer);
  }, []);

  useEffect(() => {
    const unsubscribe = NetInfo.addEventListener(state => {
      if (state.isConnected) {
        syncQueue(api);
      }
    });
    return () => unsubscribe();
  }, []);

  useEffect(() => {
    if (isLoading) return;

    const currentSegment = segments[0] as string | undefined;
    // Check if the current segment is one of the "logged out" screens
    const isAuthScreen = currentSegment === 'index' || currentSegment === 'sign-in' || currentSegment === 'register' || currentSegment === 'forgot-password' || currentSegment === 'force-password-change' || !currentSegment;

    if (!user && !isAuthScreen) {
      // User is logged out but trying to access the app. Kick them to the login screen.
      router.replace('/sign-in');
    } else if (user) {
      // If user is forced to change password, redirect them to force-password-change
      if (user.is_first_login && currentSegment !== 'force-password-change') {
        setTimeout(() => router.replace('/force-password-change'), 10);
        return;
      }

      if (user.role === 'teacher') {
        if (currentSegment !== 'teacher' && currentSegment !== 'force-password-change') {
          setTimeout(() => router.replace('/teacher/dashboard' as any), 10);
        }
        return;
      }

      if (currentSegment === 'teacher') {
        setTimeout(() => router.replace(user.has_class ? '/(tabs)' as any : '/join-class'), 10);
        return;
      }

      // If user is on an auth screen but IS logged in (and not forced to change password)
      if (currentSegment === undefined || currentSegment === 'index' || currentSegment === 'sign-in' || currentSegment === 'register' || currentSegment === 'forgot-password' || (currentSegment === 'force-password-change' && !user.is_first_login)) {
        if (user.has_class) {
          setTimeout(() => router.replace('/(tabs)' as any), 10);
        } else {
          setTimeout(() => router.replace('/join-class'), 10);
        }
      }
    }
  }, [user, isLoading, segments]);

  return (
    <><Stack screenOptions={{ headerShown: false }}>
      <Stack.Screen name="index" />
      <Stack.Screen name="sign-in" />
      <Stack.Screen name="register" />
      <Stack.Screen name="forgot-password" />
      <Stack.Screen name="force-password-change" />
      <Stack.Screen name="join-class" />
      <Stack.Screen name="(tabs)" />
      <Stack.Screen name="teacher/dashboard" />
      <Stack.Screen name="teacher/profile" />
      <Stack.Screen name="teacher/change-password" />
      <Stack.Screen name="teacher/class/[classId]" />
    </Stack>
    {(isLoading || !splashTimeElapsed) && <View style={styles.splashOverlay}><AppSplash /></View>}</>
  );
}

const styles = StyleSheet.create({
  splashOverlay: { ...StyleSheet.absoluteFill, zIndex: 10 },
});

export default function Layout() {
  return (
    <AuthProvider>
      <RootLayoutNav />
    </AuthProvider>
  );
}
