import { MaterialIcons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { Pressable, SafeAreaView, StyleSheet, Text, View } from 'react-native';

export default function ForgotPasswordScreen() {
  const router = useRouter();
  return (
    <SafeAreaView style={styles.screen}>
      <View style={styles.card}>
        <MaterialIcons name="lock-reset" size={56} color="#0061A5" />
        <Text style={styles.title}>Reset your password</Text>
        <Text style={styles.text}>Please contact your SINAG school administrator to reset your teacher account password.</Text>
        <Pressable onPress={() => router.back()} style={styles.button}>
          <Text style={styles.buttonText}>BACK TO LOGIN</Text>
        </Pressable>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#F7FAFC', alignItems: 'center', justifyContent: 'center', padding: 24 },
  card: { width: '100%', maxWidth: 400, backgroundColor: '#FFFFFF', borderRadius: 28, alignItems: 'center', padding: 28, elevation: 4 },
  title: { color: '#17212B', fontSize: 22, fontWeight: '800', marginTop: 14 },
  text: { color: '#66717F', fontSize: 15, lineHeight: 22, textAlign: 'center', marginTop: 10 },
  button: { marginTop: 24, backgroundColor: '#0061A5', borderRadius: 24, paddingHorizontal: 24, paddingVertical: 14 },
  buttonText: { color: '#FFFFFF', fontSize: 13, fontWeight: '800', letterSpacing: 1 },
});
