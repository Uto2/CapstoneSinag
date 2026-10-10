import { learningStyles, AppAlert as Alert, MobileScreen as SafeAreaView } from '../../../../sinag_shared/mobileUI';
import { MaterialIcons } from '@expo/vector-icons';
import axios from 'axios';
import { useRouter } from 'expo-router';
import React, { useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useAuth } from '../../context/AuthContext';
import api from '../../lib/api';

type PasswordFieldProps = { label: string; value: string; onChangeText: (value: string) => void; visible: boolean; onToggle: () => void };

function PasswordField({ label, value, onChangeText, visible, onToggle }: PasswordFieldProps) {
  return <><Text style={styles.label}>{label}</Text><View style={styles.inputRow}><MaterialIcons name="lock-outline" size={21} color="#718091" /><TextInput autoCapitalize="none" autoCorrect={false} secureTextEntry={!visible} value={value} onChangeText={onChangeText} style={styles.input} /><Pressable hitSlop={10} onPress={onToggle}><MaterialIcons name={visible ? 'visibility-off' : 'visibility'} size={21} color="#718091" /></Pressable></View></>;
}

export default function ChangePasswordScreen() {
  const router = useRouter();
  const { teacher, logout } = useAuth();
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [visibleField, setVisibleField] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const submit = async () => {
    if (!currentPassword || !newPassword || !confirmPassword) { Alert.alert('Missing details', 'Complete all three password fields.'); return; }
    if (newPassword !== confirmPassword) { Alert.alert('Passwords do not match', 'Enter the same new password in both fields.'); return; }
    setSaving(true);
    try {
      await api.post('/auth/change-password/', { current_password: currentPassword, new_password: newPassword, confirm_password: confirmPassword });
      Alert.alert('Password changed', 'Please log in again using your new password.', [{ text: 'Continue', onPress: async () => { await logout(); router.replace('/sign-in'); } }]);
    } catch (error: unknown) {
      const data = axios.isAxiosError(error) ? error.response?.data : null;
      const message = data?.current_password?.[0] ?? data?.new_password?.[0] ?? data?.confirm_password?.[0] ?? data?.non_field_errors?.[0] ?? 'Your password could not be changed.';
      Alert.alert('Could not change password', message);
    } finally { setSaving(false); }
  };

  return <SafeAreaView style={styles.screen}><KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={styles.flex}><ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
    <View style={styles.header}>{teacher?.is_first_login ? <View style={styles.back} /> : <Pressable onPress={() => router.back()} style={styles.back}><MaterialIcons name="arrow-back" size={24} color="#26323E" /></Pressable>}<Text style={styles.headerTitle}>{teacher?.is_first_login ? 'Secure Your Account' : 'Change Password'}</Text><View style={styles.back} /></View>
    <View style={styles.heroIcon}><MaterialIcons name="lock-reset" size={38} color="#874723" /></View><Text style={styles.title}>Create a new password</Text><Text style={styles.subtitle}>Use at least eight characters and avoid personal information or commonly used passwords.</Text>
    <View style={styles.card}>
      <PasswordField label="Current password" value={currentPassword} onChangeText={setCurrentPassword} visible={visibleField === 'current'} onToggle={() => setVisibleField((value) => value === 'current' ? null : 'current')} />
      <PasswordField label="New password" value={newPassword} onChangeText={setNewPassword} visible={visibleField === 'new'} onToggle={() => setVisibleField((value) => value === 'new' ? null : 'new')} />
      <PasswordField label="Confirm new password" value={confirmPassword} onChangeText={setConfirmPassword} visible={visibleField === 'confirm'} onToggle={() => setVisibleField((value) => value === 'confirm' ? null : 'confirm')} />
      <Pressable disabled={saving} onPress={submit} style={({ pressed }) => [styles.button, pressed && styles.pressed]}>{saving ? <ActivityIndicator color="#FFF" /> : <Text style={styles.buttonText}>UPDATE PASSWORD</Text>}</Pressable>
    </View>
  </ScrollView></KeyboardAvoidingView></SafeAreaView>;
}

const styles = learningStyles({
  screen: { flex: 1, backgroundColor: '#F6F9FC' }, flex: { flex: 1 }, content: { flexGrow: 1, padding: 20, paddingBottom: 40 }, header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }, back: { width: 42, height: 42, borderRadius: 15, backgroundColor: '#F7EDDD', alignItems: 'center', justifyContent: 'center' }, headerTitle: { color: '#17212B', fontSize: 18, fontWeight: '900' },
  heroIcon: { width: 82, height: 82, borderRadius: 27, alignSelf: 'center', alignItems: 'center', justifyContent: 'center', backgroundColor: '#F7EDDD', marginTop: 34 }, title: { color: '#17212B', fontSize: 23, fontWeight: '900', textAlign: 'center', marginTop: 18 }, subtitle: { color: '#6D7987', fontSize: 13, lineHeight: 20, textAlign: 'center', marginTop: 7, paddingHorizontal: 15 },
  card: { backgroundColor: '#FFF', borderRadius: 27, padding: 21, marginTop: 25, borderWidth: 1, borderColor: '#E8EDF3', elevation: 3, shadowColor: '#35526B', shadowOpacity: .08, shadowRadius: 14, shadowOffset: { width: 0, height: 5 } }, label: { color: '#45515F', fontSize: 12, fontWeight: '800', marginTop: 14, marginBottom: 7 }, inputRow: { minHeight: 53, borderRadius: 16, backgroundColor: '#F0F3F7', flexDirection: 'row', alignItems: 'center', paddingHorizontal: 14 }, input: { flex: 1, color: '#17212B', fontSize: 15, marginHorizontal: 10, paddingVertical: 12 }, button: { height: 52, borderRadius: 17, backgroundColor: '#874723', alignItems: 'center', justifyContent: 'center', marginTop: 26 }, buttonText: { color: '#FFF', fontSize: 13, fontWeight: '900', letterSpacing: .7 }, pressed: { opacity: .78 },
}, 'teacher');
