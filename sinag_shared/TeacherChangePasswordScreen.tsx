import { AppAlert as Alert, MobileScreen as SafeAreaView } from './mobileUI';
import { MaterialIcons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import React, { useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import type { TeacherApi } from './teacherApi';
import PasswordGuidance from './PasswordGuidance';
import { teacherCardShadow, teacherColors } from './teacherTheme';

type PasswordFieldProps = {
  label: string;
  value: string;
  onChangeText: (value: string) => void;
  visible: boolean;
  onToggle: () => void;
};

function PasswordField({ label, value, onChangeText, visible, onToggle }: PasswordFieldProps) {
  return (
    <>
      <Text style={styles.label}>{label}</Text>
      <View style={styles.inputRow}>
        <MaterialIcons name="lock-outline" size={20} color={teacherColors.inkSubtle} />
        <TextInput
          accessibilityLabel={label}
          autoCapitalize="none"
          autoCorrect={false}
          secureTextEntry={!visible}
          value={value}
          onChangeText={onChangeText}
          style={styles.input}
          placeholder="••••••••"
          placeholderTextColor={teacherColors.inkSubtle}
        />
        <Pressable accessibilityRole="button" accessibilityLabel={`${visible ? 'Hide' : 'Show'} ${label.toLowerCase()}`}
          style={{ minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' }} onPress={onToggle}>
          <MaterialIcons name={visible ? 'visibility-off' : 'visibility'} size={20} color={teacherColors.inkSubtle} />
        </Pressable>
      </View>
    </>
  );
}

export default function TeacherChangePasswordScreen({
  api,
  isFirstLogin,
  logout,
  loginRoute = '/',
}: {
  api: TeacherApi;
  isFirstLogin?: boolean;
  logout: () => Promise<void> | void;
  loginRoute?: string;
}) {
  const router = useRouter();
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [visibleField, setVisibleField] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const submit = async () => {
    if (!currentPassword || !newPassword || !confirmPassword) {
      Alert.alert('Missing details', 'Complete all three password fields.');
      return;
    }
    if (newPassword !== confirmPassword) {
      Alert.alert('Passwords do not match', 'Enter the same new password in both fields.');
      return;
    }
    setSaving(true);
    try {
      await api.post('/auth/change-password/', {
        current_password: currentPassword,
        new_password: newPassword,
        confirm_password: confirmPassword,
      });
      Alert.alert('Password changed', 'Please log in again using your new password.', [
        {
          text: 'Continue',
          onPress: async () => {
            await logout();
            router.replace(loginRoute as any);
          },
        },
      ]);
    } catch (error: any) {
      const data = error?.response?.data ?? null;
      const message =
        data?.current_password?.[0] ??
        data?.new_password?.join('\n') ??
        data?.confirm_password?.[0] ??
        data?.non_field_errors?.[0] ??
        data?.error ?? data?.detail ??
        (error.response ? 'Your password could not be changed.' : 'Cannot connect. Check your connection and try again.');
      Alert.alert('Could not change password', message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <SafeAreaView style={styles.screen}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={styles.flex}>
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          <View style={styles.header}>
            {isFirstLogin ? (
              <View style={styles.backPlaceholder} />
            ) : (
              <Pressable onPress={() => router.back()} style={styles.back}>
                <MaterialIcons name="arrow-back" size={22} color={teacherColors.ink} />
              </Pressable>
            )}
            <View style={{ alignItems: 'center' }}>
              <Text style={styles.eyebrow}>ACCOUNT SECURITY</Text>
              <Text style={styles.headerTitle}>{isFirstLogin ? 'Secure Your Account' : 'Change Password'}</Text>
            </View>
            <View style={styles.backPlaceholder} />
          </View>

          <View style={styles.heroIcon}>
            <MaterialIcons name="lock-reset" size={38} color={teacherColors.primary} />
          </View>
          <Text style={styles.title}>Create a new password</Text>
          <Text style={styles.subtitle}>
            Choose a long passphrase and follow the requirements below.
          </Text>

          <View style={styles.card}>
            <PasswordField
              label={isFirstLogin ? 'Temporary password' : 'Current password'}
              value={currentPassword}
              onChangeText={setCurrentPassword}
              visible={visibleField === 'current'}
              onToggle={() => setVisibleField((v) => (v === 'current' ? null : 'current'))}
            />
            <PasswordField
              label="New password"
              value={newPassword}
              onChangeText={setNewPassword}
              visible={visibleField === 'new'}
              onToggle={() => setVisibleField((v) => (v === 'new' ? null : 'new'))}
            />
            <PasswordField
              label="Confirm new password"
              value={confirmPassword}
              onChangeText={setConfirmPassword}
              visible={visibleField === 'confirm'}
              onToggle={() => setVisibleField((v) => (v === 'confirm' ? null : 'confirm'))}
            />
            <PasswordGuidance api={api} password={newPassword} confirmation={confirmPassword} />
            <Pressable
              disabled={saving}
              onPress={submit}
              style={styles.button}
            >
              {saving ? <ActivityIndicator color="#FFF" /> : <Text style={styles.buttonText}>UPDATE PASSWORD</Text>}
            </Pressable>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: teacherColors.canvas },
  flex: { flex: 1 },
  content: { flexGrow: 1, padding: 18, paddingBottom: 40 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  back: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: teacherColors.surfaceSubtle,
    borderWidth: 1,
    borderColor: teacherColors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  backPlaceholder: { width: 40, height: 40 },
  eyebrow: { fontSize: 10, fontWeight: '800', color: teacherColors.primary, letterSpacing: 0.9 },
  headerTitle: { color: teacherColors.ink, fontSize: 18, fontWeight: '900' },
  heroIcon: {
    width: 74,
    height: 74,
    borderRadius: 22,
    alignSelf: 'center',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: teacherColors.primarySoft,
    borderWidth: 1,
    borderColor: teacherColors.primaryBorder,
    marginTop: 24,
  },
  title: { color: teacherColors.ink, fontSize: 21, fontWeight: '900', textAlign: 'center', marginTop: 14 },
  subtitle: {
    color: teacherColors.inkSecondary,
    fontSize: 13,
    lineHeight: 20,
    textAlign: 'center',
    marginTop: 6,
    paddingHorizontal: 15,
  },
  card: {
    backgroundColor: teacherColors.surface,
    borderRadius: 20,
    padding: 20,
    marginTop: 20,
    borderWidth: 1,
    borderColor: teacherColors.border,
    ...teacherCardShadow,
  },
  label: { color: teacherColors.ink, fontSize: 12.5, fontWeight: '800', marginTop: 14, marginBottom: 7 },
  inputRow: {
    minHeight: 48,
    borderRadius: 13,
    backgroundColor: teacherColors.canvas,
    borderWidth: 1,
    borderColor: teacherColors.border,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 13,
  },
  input: { flex: 1, color: teacherColors.ink, fontSize: 15, marginHorizontal: 10, paddingVertical: 11 },
  button: {
    height: 48,
    borderRadius: 13,
    backgroundColor: teacherColors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 22,
  },
  buttonText: { color: '#FFFFFF', fontSize: 13.5, fontWeight: '800', letterSpacing: 0.4 },
  pressed: { opacity: 0.84 },
});
