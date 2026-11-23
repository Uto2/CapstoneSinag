import { NoticeProvider } from '../../../sinag_shared/mobileUI';
import { Stack, useRouter, useSegments } from 'expo-router';
import '../global.css';
import { AuthProvider, useAuth } from '../context/AuthContext';
import { useEffect, useState } from 'react';
import AppSplash from '../components/AppSplash';
import { AppState, StyleSheet, View } from 'react-native';
import NetInfo from '@react-native-community/netinfo';
import { syncQueue } from '../lib/offlineSync';
import api from '../lib/api';
import { refreshCoreContent } from '../lib/content/coreStatus';
import { createSyncScheduler } from '../lib/syncScheduler';

function RootLayoutNav() {
  const { user, isLoading, isHydrating } = useAuth();
  const segments = useSegments();
  const router = useRouter();
  const [splashTimeElapsed, setSplashTimeElapsed] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => setSplashTimeElapsed(true), 800);
    return () => clearTimeout(timer);
  }, []);

  useEffect(() => {
    if (isLoading || user?.role !== 'student') return;
    const scheduler = createSyncScheduler(user.user_id, () => syncQueue(api, user.user_id));
    let connected = true;
    const unsubscribe = NetInfo.addEventListener(state => {
      connected = state.isConnected !== false;
      if (connected) { void refreshCoreContent(api); void scheduler.trigger(true); }
    });
    const foreground = AppState.addEventListener('change', state => { if (state === 'active' && connected) { void refreshCoreContent(api); void scheduler.trigger(true); } });
    const interval = setInterval(() => { if (connected && AppState.currentState !== 'background') void scheduler.trigger(); }, 15000);
    void refreshCoreContent(api);
    void scheduler.trigger(true);
    return () => { scheduler.stop(); unsubscribe(); foreground.remove(); clearInterval(interval); };
  }, [user?.user_id, isLoading]);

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

  // Protected screens must not send requests before stored authentication has
  // restored its account scope. A visual overlay alone still mounts their effects.
  if (isLoading) return <View style={{ flex: 1 }}><AppSplash /></View>;

  const showSplashOverlay = isHydrating || (!user && !splashTimeElapsed);

  return (
    <View style={{ flex: 1 }}>
      <Stack key={user ? `${user.user_id}:${user.role}:${user.school_code}` : 'signed-out'} screenOptions={{ headerShown: false }}>
        <Stack.Screen name="index" />
        <Stack.Screen name="sign-in" />
        <Stack.Screen name="register" />
        <Stack.Screen name="forgot-password" />
        <Stack.Screen name="force-password-change" />
        <Stack.Screen name="join-class" />
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="teacher/dashboard" options={{ animation: 'none' }} />
        <Stack.Screen name="teacher/profile" options={{ animation: 'none' }} />
        <Stack.Screen name="teacher/review-queue" options={{ animation: 'none' }} />
        <Stack.Screen name="teacher/heatmap" options={{ animation: 'none' }} />
        <Stack.Screen name="teacher/change-password" />
        <Stack.Screen name="teacher/class/[classId]" />
      </Stack>
      {showSplashOverlay && (
        <View style={styles.splashOverlay}>
          <AppSplash />
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  splashOverlay: { ...StyleSheet.absoluteFill, zIndex: 10 },
});

export default function Layout() {
  return (
    <AuthProvider>
      <NoticeProvider role="student"><RootLayoutNav /></NoticeProvider>
    </AuthProvider>
  );
}
