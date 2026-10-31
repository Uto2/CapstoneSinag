import { NoticeProvider } from '../../../sinag_shared/mobileUI';
import { Stack, useRouter, useSegments } from 'expo-router';
import { useEffect } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { AuthProvider, useAuth } from '../context/AuthContext';

function RootNavigator() {
  const { teacher, isLoading } = useAuth();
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
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
        <ActivityIndicator size="large" color="#0061A5" />
      </View>
    );
  }

  return <Stack key={teacher ? `${teacher.user_id}:${teacher.school_code}` : 'signed-out'} screenOptions={{ headerShown: false }} />;
}

export default function RootLayout() {
  return (
    <AuthProvider>
      <NoticeProvider role="teacher"><RootNavigator /></NoticeProvider>
    </AuthProvider>
  );
}
