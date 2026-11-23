import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Image, ImageBackground, KeyboardAvoidingView, Platform, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { MaterialIcons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import api from '../lib/api';
import PasswordGuidance from '../../../sinag_shared/PasswordGuidance';

export default function ForgotPasswordScreen() {
  const router = useRouter();
  const codeInput = useRef<React.ComponentRef<typeof TextInput>>(null);
  const [step, setStep] = useState<'email' | 'code' | 'password' | 'done'>('email');
  const [email, setEmail] = useState('');
  const [otp, setOtp] = useState('');
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [visible, setVisible] = useState(false);
  const [confirmVisible, setConfirmVisible] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [cooldown, setCooldown] = useState(0);
  useEffect(() => {
    if (!cooldown) return;
    const timer = setTimeout(() => setCooldown(n => n - 1), 1000);
    return () => clearTimeout(timer);
  }, [cooldown]);
  const changeStep = (next: typeof step) => { setError(''); setStep(next); };
  const requestCode = async () => {
    if (busy || !email.trim()) return;
    setBusy(true); setError('');
    try {
      await api.post('/auth/request-password-reset/', { email: email.trim(), role: 'mobile' });
      setOtp(''); setCooldown(60); setStep('code');
    } catch (e: any) { setError(e.response?.data?.error || e.response?.data?.detail || 'Could not send code. Try again.'); }
    finally { setBusy(false); }
  };
  const verifyCode = async () => {
    if (busy || otp.length !== 6) return;
    setBusy(true); setError('');
    try {
      await api.post('/auth/verify-password-reset-code/', { email: email.trim(), role: 'mobile', otp });
      setStep('password');
    } catch (e: any) {
      setError(e.response?.data?.error || e.response?.data?.detail || 'Could not verify code. Try again.');
    } finally { setBusy(false); }
  };
  const resetPassword = async () => {
    if (busy || password.length < 8 || password !== confirmation) return;
    setBusy(true); setError('');
    try {
      await api.post('/auth/confirm-password-reset/', { email: email.trim(), role: 'mobile', otp, new_password: password });
      setPassword(''); setConfirmation(''); setOtp(''); setStep('done');
    } catch (e: any) {
      const data = e.response?.data;
      setError(data?.new_password?.join(' ') || data?.error || data?.detail || 'Could not reset password. Try again.');
      if (/OTP|code|expired/i.test(data?.error || '')) setStep('code');
    } finally { setBusy(false); }
  };
  const maskedEmail = email.replace(/^(.{2})[^@]*(@.*)$/, '$1****$2');
  const disabled = busy || (step === 'email' ? !email.trim() : step === 'code' ? otp.length !== 6 : step === 'password' ? password.length < 8 || password !== confirmation : false);
  return <ImageBackground source={require('../../assets/images/sinag-splash-background.png')} style={{ flex: 1 }}><SafeAreaView style={styles.screen}>
    <KeyboardAvoidingView style={styles.layout} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
      <Image source={require('../../assets/images/sinag-logo.png')} style={styles.brandLogo} resizeMode="contain" accessibilityLabel="SINAG Logo" />
      <View style={styles.card}>
        <View style={styles.icon}><MaterialIcons name={step === 'done' ? 'check' : step === 'password' ? 'lock-outline' : 'mail-outline'} size={24} color="#70253E" /></View>
        <Text style={styles.title}>{step === 'email' ? 'Forgot password?' : step === 'code' ? 'Check your email' : step === 'password' ? 'Create a new password' : 'Password updated'}</Text>
        <Text style={styles.subtitle}>{step === 'email' ? 'Enter your registered email to get a reset code.' : step === 'code' ? 'Enter the latest 6-digit code sent to' : step === 'password' ? 'Choose a new, secure password.' : 'You can now sign in with your new password.'}</Text>
        {step === 'code' && <Text style={styles.email}>{maskedEmail}</Text>}
        {step === 'email' && <TextInput style={styles.input} placeholderTextColor="#967668" placeholder="Email address" accessibilityLabel="Email address" value={email} onChangeText={setEmail} autoCapitalize="none" autoCorrect={false} keyboardType="email-address" autoComplete="email" />}
        {step === 'code' && <View style={styles.codeArea}>
          <TouchableOpacity activeOpacity={1} accessibilityLabel="Enter six-digit code" onPress={() => codeInput.current?.focus()} style={styles.codeRow}>
            {Array.from({ length: 6 }, (_, i) => <View key={i} style={[styles.codeBox, otp.length === i && styles.activeBox]}><Text style={styles.digit}>{otp[i] || ''}</Text></View>)}
          </TouchableOpacity>
          <TextInput ref={codeInput} style={styles.codeInput} value={otp} onChangeText={v => setOtp(v.replace(/[^0-9]/g, '').slice(0, 6))} keyboardType="number-pad" autoComplete="sms-otp" textContentType="oneTimeCode" maxLength={6} accessibilityLabel="Security code" />
        </View>}
        {step === 'password' && <View style={styles.fields}>
          <View style={styles.passwordRow}>
            <MaterialIcons name="lock-outline" size={18} color="#70253E" />
            <TextInput style={styles.passwordInput} placeholderTextColor="#967668" placeholder="New password" accessibilityLabel="New password" value={password} onChangeText={setPassword} secureTextEntry={!visible} autoCapitalize="none" autoCorrect={false} autoComplete="new-password" />
            <TouchableOpacity onPress={() => setVisible(!visible)} accessibilityLabel={visible ? 'Hide password' : 'Show password'} style={styles.eye}><MaterialIcons name={visible ? 'visibility' : 'visibility-off'} size={20} color="#70253E" /></TouchableOpacity>
          </View>
          <View style={styles.passwordRow}>
            <MaterialIcons name="verified-user" size={18} color="#70253E" />
            <TextInput style={styles.passwordInput} placeholderTextColor="#967668" placeholder="Confirm password" accessibilityLabel="Confirm password" value={confirmation} onChangeText={setConfirmation} secureTextEntry={!confirmVisible} autoCapitalize="none" autoCorrect={false} autoComplete="new-password" />
            <TouchableOpacity onPress={() => setConfirmVisible(!confirmVisible)} accessibilityLabel={confirmVisible ? 'Hide confirmation' : 'Show confirmation'} style={styles.eye}><MaterialIcons name={confirmVisible ? 'visibility' : 'visibility-off'} size={20} color="#70253E" /></TouchableOpacity>
          </View>
          <PasswordGuidance api={api} password={password} confirmation={confirmation} />
        </View>}
        {!!error && <Text accessibilityLiveRegion="polite" style={styles.error}>{error}</Text>}
        <TouchableOpacity style={[styles.button, disabled && styles.disabled]} disabled={disabled} onPress={step === 'email' ? requestCode : step === 'code' ? verifyCode : step === 'password' ? resetPassword : () => router.replace('/sign-in')}>
          {busy ? <ActivityIndicator color="#FFF" /> : <Text style={styles.buttonText}>{step === 'email' ? 'Send code' : step === 'code' ? 'Verify code' : step === 'password' ? 'Reset password' : 'Sign in'}</Text>}
        </TouchableOpacity>
        {step === 'code' && <>
          <TouchableOpacity disabled={busy || cooldown > 0} onPress={requestCode}><Text style={styles.resend}>{cooldown ? `Resend in ${Math.floor(cooldown / 60)}:${String(cooldown % 60).padStart(2, '0')}` : 'Resend code'}</Text></TouchableOpacity>
          <TouchableOpacity disabled={busy} onPress={() => changeStep('email')}><Text style={styles.link}>Use a different email</Text></TouchableOpacity>
        </>}
        {step === 'password' && <TouchableOpacity disabled={busy} onPress={() => changeStep('code')}><Text style={styles.link}>Change code</Text></TouchableOpacity>}
        {step === 'email' && <TouchableOpacity onPress={() => router.replace('/sign-in')}><Text style={styles.link}>Back to sign in</Text></TouchableOpacity>}
      </View>
    </KeyboardAvoidingView>
  </SafeAreaView></ImageBackground>;
}
const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: 'transparent' },
  layout: { flex: 1, justifyContent: 'center', paddingHorizontal: 28, paddingVertical: 12 },
  brandLogo: { width: 112, height: 118, alignSelf: 'center', marginBottom: 12 },
  card: { width: '100%', maxWidth: 350, alignSelf: 'center', backgroundColor: '#FFFAF1', borderRadius: 24, padding: 20, borderWidth: 1, borderColor: '#EED9AB' },
  icon: { alignSelf: 'center', width: 48, height: 48, borderRadius: 24, backgroundColor: '#FFEAB0', alignItems: 'center', justifyContent: 'center', marginBottom: 12 },
  title: { color: '#652139', fontSize: 23, fontWeight: '800', textAlign: 'center' },
  subtitle: { color: '#967668', fontSize: 14, lineHeight: 20, textAlign: 'center', marginTop: 8 },
  email: { textAlign: 'center', color: '#652139', fontWeight: '700', marginTop: 2 },
  input: { height: 50, borderRadius: 14, borderWidth: 1, borderColor: '#EABF62', backgroundColor: '#FFF4DA', paddingHorizontal: 14, marginTop: 20, color: '#542C3D', fontSize: 16 },
  fields: { marginTop: 18, gap: 10 },
  passwordRow: { flexDirection: 'row', alignItems: 'center', paddingLeft: 12, borderWidth: 1, borderColor: '#EABF62', borderRadius: 14, backgroundColor: '#FFF4DA', height: 50 },
  passwordInput: { flex: 1, minWidth: 0, paddingHorizontal: 10, color: '#542C3D', fontSize: 16 },
  eye: { padding: 12 },
  codeArea: { marginTop: 24 },
  codeRow: { flexDirection: 'row', gap: 7 },
  codeBox: { flex: 1, height: 52, borderRadius: 12, borderWidth: 1, borderColor: '#EABF62', backgroundColor: '#FFF4DA', alignItems: 'center', justifyContent: 'center' },
  activeBox: { borderColor: '#70253E', borderWidth: 2 },
  digit: { fontSize: 23, color: '#652139', fontWeight: '700' },
  codeInput: { position: 'absolute', width: 1, height: 1, opacity: 0.01 },
  button: { minHeight: 48, backgroundColor: '#7A304A', borderRadius: 14, alignItems: 'center', justifyContent: 'center', marginTop: 20 },
  disabled: { backgroundColor: '#F5D5A8' },
  buttonText: { color: '#FFF', fontWeight: '700', fontSize: 15 },
  link: { textAlign: 'center', color: '#70253E', textDecorationLine: 'underline', fontWeight: '600', marginTop: 16, fontSize: 13 },
  resend: { textAlign: 'center', color: '#967668', marginTop: 18, fontSize: 13 },
  error: { color: '#AE3E45', fontSize: 12, marginTop: 12 },
});
