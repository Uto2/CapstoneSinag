import React, { useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { MaterialIcons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import api from '../lib/api';

type RegistrationForm = {
  first_name: string;
  last_name: string;
  email: string;
  password: string;
  confirm_password: string;
};

const initialForm: RegistrationForm = {
  first_name: '',
  last_name: '',
  email: '',
  password: '',
  confirm_password: '',
};

export default function StudentRegistrationScreen() {
  const [form, setForm] = useState(initialForm);
  const [isLoading, setIsLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const router = useRouter();

  const update = (field: keyof RegistrationForm, value: string) => {
    setForm((current) => ({ ...current, [field]: value }));
  };

  const handleRegister = async () => {
    if (Object.values(form).some((value) => !value.trim())) {
      Alert.alert('Missing Information', 'Please complete every field.');
      return;
    }
    if (form.password !== form.confirm_password) {
      Alert.alert('Password Mismatch', 'The passwords do not match.');
      return;
    }

    setIsLoading(true);
    try {
      await api.post('/auth/register/student/', {
        ...form,
        first_name: form.first_name.trim(),
        last_name: form.last_name.trim(),
        email: form.email.trim().toLowerCase(),
      });
      Alert.alert('Account Created', 'Log in with your email and password.', [
        { text: 'Continue', onPress: () => router.replace('/') },
      ]);
    } catch (error: any) {
      const data = error.response?.data;
      const firstError = data && typeof data === 'object'
        ? Object.values(data).flat().find(Boolean)
        : null;
      Alert.alert('Registration Failed', String(firstError || 'Unable to create your account.'));
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <SafeAreaView className="flex-1 bg-surface-bright">
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} className="flex-1">
        <ScrollView contentContainerStyle={{ flexGrow: 1, justifyContent: 'center', padding: 24 }} keyboardShouldPersistTaps="handled">
          <View className="w-full max-w-[420px] self-center rounded-3xl bg-white p-6">
            <TouchableOpacity onPress={() => router.back()} className="self-start p-2 -ml-2">
              <MaterialIcons name="arrow-back" size={24} color="#0061a5" />
            </TouchableOpacity>

            <View className="items-center mb-6">
              <View className="w-16 h-16 rounded-full bg-primary-fixed items-center justify-center mb-3">
                <MaterialIcons name="person-add" size={32} color="#0061a5" />
              </View>
              <Text className="text-2xl font-bold text-on-surface">Create Student Account</Text>
              <Text className="text-on-surface-variant text-center mt-2">
                No LRN is needed. After logging in, use your teacher's class code to enroll.
              </Text>
            </View>

            <View className="flex-row gap-3">
              <Field icon="person-outline" placeholder="First name" value={form.first_name} onChangeText={(v) => update('first_name', v)} half />
              <Field icon="person-outline" placeholder="Last name" value={form.last_name} onChangeText={(v) => update('last_name', v)} half />
            </View>
            <Field icon="mail-outline" placeholder="Email address" value={form.email} onChangeText={(v) => update('email', v)} autoCapitalize="none" keyboardType="email-address" />
            <Field icon="lock-outline" placeholder="Password" value={form.password} onChangeText={(v) => update('password', v)} secureTextEntry={!showPassword} />
            <Field icon="lock-outline" placeholder="Confirm password" value={form.confirm_password} onChangeText={(v) => update('confirm_password', v)} secureTextEntry={!showPassword} />

            <TouchableOpacity onPress={() => setShowPassword((value) => !value)} className="flex-row items-center self-end mb-4">
              <MaterialIcons name={showPassword ? 'visibility-off' : 'visibility'} size={18} color="#0061a5" />
              <Text className="text-primary ml-2">{showPassword ? 'Hide passwords' : 'Show passwords'}</Text>
            </TouchableOpacity>

            <TouchableOpacity onPress={handleRegister} disabled={isLoading} className="w-full py-4 bg-primary rounded-full flex-row justify-center items-center">
              {isLoading ? <ActivityIndicator color="#ffffff" /> : <Text className="text-on-primary font-bold uppercase tracking-wider">Register</Text>}
            </TouchableOpacity>

            <TouchableOpacity onPress={() => router.replace('/')} className="mt-5 self-center">
              <Text className="text-on-surface-variant">Already have an account? <Text className="font-bold text-primary">Log in</Text></Text>
            </TouchableOpacity>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

function Field({ icon, half, ...props }: React.ComponentProps<typeof TextInput> & { icon: keyof typeof MaterialIcons.glyphMap; half?: boolean }) {
  return (
    <View className={`${half ? 'flex-1' : 'w-full'} flex-row items-center bg-surface-container-high rounded-2xl px-4 mt-3`}>
      <MaterialIcons name={icon} size={21} color="#707884" />
      <TextInput {...props} className="flex-1 ml-3 py-4 text-on-surface" placeholderTextColor="#9ca3af" />
    </View>
  );
}
