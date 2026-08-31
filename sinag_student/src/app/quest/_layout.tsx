import { Stack } from 'expo-router';

export default function QuestLayout() {
  return (
    <Stack screenOptions={{ headerShown: false, animation: 'fade' }}>
      <Stack.Screen name="lesson" options={{ presentation: 'fullScreenModal' }} />
      <Stack.Screen name="quiz" options={{ presentation: 'fullScreenModal', gestureEnabled: false }} />
      <Stack.Screen name="victory" options={{ presentation: 'fullScreenModal', gestureEnabled: false }} />
      <Stack.Screen name="analytics" options={{ presentation: 'fullScreenModal' }} />
    </Stack>
  );
}
