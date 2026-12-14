import { NoticeProvider } from '../../../sinag_shared/mobileUI';
import { Stack, useRouter, useSegments } from 'expo-router';
import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import BrandSplash from '../../../sinag_shared/BrandSplash';
import { AuthProvider, useAuth } from '../context/AuthContext';

function RootNavigator() {
  const { teacher, isLoading, isHydrating } = useAuth();
  const segments = useSegments();
  const router = useRouter();

  useEffect(() => {
    if (isLoading) return;
    const route = segments[0];

    if (teacher?.is_first_login && route !== 'change-password') {
      router.replace('/change-password');
      return;
    }
    if (teacher && !teacher.is_first_login && route === undefined) router.replace('/dashboard');
    if (!teacher && route !== undefined && route !== 'forgot-password') router.replace('/');
  }, [isLoading, segments, teacher, router]);

  if (isLoading) {
    return <BrandSplash />;
  }

  return (
    <View style={{ flex: 1 }}>
      <Stack key={teacher ? teacher.user_id : 'signed-out'} screenOptions={{ headerShown: false }}>
        <Stack.Screen name="dashboard" options={{ animation: 'none' }} />
        <Stack.Screen name="review-queue" options={{ animation: 'none' }} />
        <Stack.Screen name="heatmap" options={{ animation: 'none' }} />
        <Stack.Screen name="profile" options={{ animation: 'none' }} />
      </Stack>
      {isHydrating ? (
        <View style={styles.splashOverlay}>
          <BrandSplash />
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  splashOverlay: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, zIndex: 10 },
});

export default function RootLayout() {
  return (
    <AuthProvider>
      <NoticeProvider role="teacher"><RootNavigator /></NoticeProvider>
    </AuthProvider>
  );
}
