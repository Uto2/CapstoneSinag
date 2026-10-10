import { learningStyles, AppAlert as Alert, MobileScreen as SafeAreaView } from '../../../../sinag_shared/mobileUI';
import { MaterialIcons } from '@expo/vector-icons';
import axios from 'axios';
import { useFocusEffect, useRouter } from 'expo-router';
import React, { useCallback, useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useAuth } from '../../context/AuthContext';
import api from '../../lib/api';

type Profile = { id: string; username: string; first_name: string; last_name: string; role: string; school_code: string | null };

export default function ProfileScreen() {
  const router = useRouter();
  const { teacher, logout, updateTeacher } = useAuth();
  const [username, setUsername] = useState(teacher?.username ?? '');
  const [firstName, setFirstName] = useState(teacher?.first_name ?? '');
  const [lastName, setLastName] = useState(teacher?.last_name ?? '');
  const [schoolCode, setSchoolCode] = useState(teacher?.school_code ?? '');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useFocusEffect(useCallback(() => {
    let active = true;
    api.get<Profile>('/auth/profile/').then(({ data }) => {
      if (!active) return;
      setUsername(data.username); setFirstName(data.first_name); setLastName(data.last_name); setSchoolCode(data.school_code ?? '');
      updateTeacher({ username: data.username, first_name: data.first_name, last_name: data.last_name, school_code: data.school_code });
    }).catch(async (error: unknown) => {
      if (axios.isAxiosError(error) && error.response?.status === 401) {
        await logout();
        Alert.alert('Session expired', 'Please log in again.', [{ text: 'OK', onPress: () => router.replace('/sign-in') }]);
      } else Alert.alert('Could not load profile', 'Make sure the backend is running, then try again.');
    }).finally(() => active && setLoading(false));
    return () => { active = false; };
  }, []));

  const save = async () => {
    if (!username.trim() || !firstName.trim() || !lastName.trim()) { Alert.alert('Missing details', 'Complete your username, first name, and last name.'); return; }
    setSaving(true);
    try {
      const { data } = await api.patch<Profile>('/auth/profile/', { username: username.trim(), first_name: firstName.trim(), last_name: lastName.trim() });
      updateTeacher({ username: data.username, first_name: data.first_name, last_name: data.last_name, school_code: data.school_code });
      Alert.alert('Profile updated', 'Your changes have been saved.');
    } catch (error: unknown) {
      const details = axios.isAxiosError(error) ? error.response?.data : null;
      const message = details?.username?.[0] ?? details?.first_name?.[0] ?? details?.last_name?.[0] ?? 'Your profile could not be updated.';
      Alert.alert('Could not save profile', message);
    } finally { setSaving(false); }
  };

  const confirmLogout = () => {
    if (Platform.OS === 'web') { void logout().then(() => router.replace('/sign-in')); return; }
    Alert.alert('Log out?', 'You will return to the teacher login screen.', [
    { text: 'Cancel', style: 'cancel' },
    { text: 'Log out', style: 'destructive', onPress: async () => { await logout(); router.replace('/sign-in'); } },
    ]);
  };

  return <SafeAreaView style={styles.screen}><KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={styles.flex}><ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
    <View style={styles.header}><Pressable accessibilityLabel="Back to dashboard" onPress={() => router.back()} style={styles.iconButton}><MaterialIcons name="arrow-back" size={23} color="#26323E" /></Pressable><View><Text style={styles.headerTitle}>My Profile</Text><Text style={styles.headerSubtitle}>Manage your teacher account</Text></View><View style={styles.headerMark}><MaterialIcons name="verified-user" size={21} color="#874723" /></View></View>
    {loading ? <ActivityIndicator style={styles.loader} size="large" color="#874723" /> : <>
      <View style={styles.profileHero}><View style={styles.heroOrbLarge} /><View style={styles.heroOrbSmall} />
        <View style={styles.avatar}><Text style={styles.avatarText}>{`${firstName.charAt(0)}${lastName.charAt(0)}`.toUpperCase()}</Text></View>
        <View style={styles.heroCopy}><Text style={styles.name}>{firstName} {lastName}</Text><Text style={styles.username}>@{username}</Text><View style={styles.rolePill}><MaterialIcons name="school" size={13} color="#874723" /><Text style={styles.role}>TEACHER Â· {schoolCode || 'NO SCHOOL'}</Text></View></View>
      </View>
      <View style={styles.card}>
        <View style={styles.cardHeading}><View style={styles.cardHeadingIcon}><MaterialIcons name="person-outline" size={21} color="#874723" /></View><View><Text style={styles.cardTitle}>Personal Information</Text><Text style={styles.cardSubtitle}>Update how your name appears</Text></View></View>
        <Text style={styles.label}>Username</Text><View style={styles.inputRow}><MaterialIcons name="alternate-email" size={20} color="#728090" /><TextInput autoCapitalize="none" value={username} onChangeText={setUsername} style={styles.input} /></View>
        <View style={styles.nameFields}><View style={styles.halfField}><Text style={styles.label}>First name</Text><View style={styles.inputRow}><TextInput value={firstName} onChangeText={setFirstName} style={[styles.input, styles.nameInput]} /></View></View><View style={styles.halfField}><Text style={styles.label}>Last name</Text><View style={styles.inputRow}><TextInput value={lastName} onChangeText={setLastName} style={[styles.input, styles.nameInput]} /></View></View></View>
        <View style={styles.schoolRow}><View style={styles.schoolIcon}><MaterialIcons name="apartment" size={20} color="#687584" /></View><View style={styles.schoolCopy}><Text style={styles.schoolLabel}>SCHOOL CODE</Text><Text style={styles.schoolValue}>{schoolCode || 'Not assigned'}</Text></View><MaterialIcons name="lock-outline" size={18} color="#9AA4B2" /></View>
        <Pressable disabled={saving} onPress={save} style={({ pressed }) => [styles.saveButton, saving && styles.saving, pressed && styles.pressed]}>{saving ? <ActivityIndicator color="#FFF" /> : <><MaterialIcons name="check" size={19} color="#FFFFFF" /><Text style={styles.saveText}>Save changes</Text></>}</Pressable>
      </View>
      <View style={styles.securityCard}><View style={styles.securityHeading}><View style={styles.securityIcon}><MaterialIcons name="shield" size={22} color="#874723" /></View><View><Text style={styles.securityTitle}>Password & Security</Text><Text style={styles.securitySubtitle}>Keep your teacher account protected</Text></View></View>
        <Pressable onPress={() => router.push('/teacher/change-password' as any)} style={({ pressed }) => [styles.securityRow, pressed && styles.rowPressed]}><View style={styles.lockIcon}><MaterialIcons name="lock-reset" size={21} color="#465565" /></View><View style={styles.securityRowCopy}><Text style={styles.securityRowText}>Change password</Text><Text style={styles.securityRowHint}>Update your account password</Text></View><MaterialIcons name="chevron-right" size={24} color="#96A2AF" /></Pressable>
      </View>
      <Pressable onPress={confirmLogout} style={({ pressed }) => [styles.logoutButton, pressed && styles.pressed]}><MaterialIcons name="logout" size={20} color="#C83D42" /><Text style={styles.logoutText}>LOG OUT</Text></Pressable>
    </>}
  </ScrollView></KeyboardAvoidingView></SafeAreaView>;
}

const styles = learningStyles({
  screen: { flex: 1, backgroundColor: '#F5F8FC' }, flex: { flex: 1 }, content: { flexGrow: 1, paddingHorizontal: 20, paddingTop: 12, paddingBottom: 38 },
  header: { minHeight: 52, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }, iconButton: { width: 43, height: 43, borderRadius: 15, alignItems: 'center', justifyContent: 'center', backgroundColor: '#E9EFF6' }, headerTitle: { color: '#17212B', fontSize: 18, fontWeight: '900', textAlign: 'center' }, headerSubtitle: { color: '#7B8794', fontSize: 10, textAlign: 'center', marginTop: 2 }, headerMark: { width: 43, height: 43, borderRadius: 15, backgroundColor: '#F7EDDD', alignItems: 'center', justifyContent: 'center' }, loader: { flex: 1, marginTop: 120 },
  profileHero: { minHeight: 110, borderRadius: 27, backgroundColor: '#874723', marginTop: 20, padding: 20, flexDirection: 'row', alignItems: 'center', overflow: 'hidden', shadowColor: '#874723', shadowOpacity: .22, shadowRadius: 14, shadowOffset: { width: 0, height: 6 }, elevation: 5 }, heroOrbLarge: { position: 'absolute', width: 190, height: 190, borderRadius: 95, right: -64, top: -86, backgroundColor: '#159DE7', opacity: .7 }, heroOrbSmall: { position: 'absolute', width: 75, height: 75, borderRadius: 38, left: -28, bottom: -37, backgroundColor: '#62C5F5', opacity: .35 }, avatar: { width: 79, height: 79, borderRadius: 25, alignItems: 'center', justifyContent: 'center', backgroundColor: '#FFFFFF', borderWidth: 4, borderColor: '#AEE3FD' }, avatarText: { color: '#874723', fontSize: 25, fontWeight: '900' }, heroCopy: { flex: 1, marginLeft: 16 }, name: { color: '#FFFFFF', fontSize: 21, fontWeight: '900' }, username: { color: '#D5F0FF', fontSize: 12, marginTop: 3 }, rolePill: { alignSelf: 'flex-start', flexDirection: 'row', gap: 5, alignItems: 'center', backgroundColor: '#FFFFFF', borderRadius: 10, paddingHorizontal: 9, paddingVertical: 5, marginTop: 10 }, role: { color: '#874723', fontSize: 8, fontWeight: '900', letterSpacing: .6 },
  card: { backgroundColor: '#FFF', borderRadius: 26, padding: 20, marginTop: 18, borderWidth: 1, borderColor: '#E7EDF3', elevation: 2, shadowColor: '#35526B', shadowOpacity: .07, shadowRadius: 13, shadowOffset: { width: 0, height: 5 } }, cardHeading: { flexDirection: 'row', alignItems: 'center', marginBottom: 7 }, cardHeadingIcon: { width: 42, height: 42, borderRadius: 14, backgroundColor: '#F7EDDD', alignItems: 'center', justifyContent: 'center', marginRight: 11 }, cardTitle: { color: '#17212B', fontSize: 15, fontWeight: '900' }, cardSubtitle: { color: '#7A8694', fontSize: 10, marginTop: 2 }, label: { color: '#596575', fontSize: 11, fontWeight: '800', marginTop: 14, marginBottom: 7 }, inputRow: { minHeight: 51, borderRadius: 15, backgroundColor: '#F1F4F8', borderWidth: 1, borderColor: '#E7ECF1', flexDirection: 'row', alignItems: 'center', paddingHorizontal: 13 }, input: { flex: 1, color: '#17212B', fontSize: 14, marginLeft: 9, paddingVertical: 11 }, nameFields: { flexDirection: 'row', gap: 10 }, halfField: { flex: 1 }, nameInput: { marginLeft: 0 }, schoolRow: { minHeight: 59, borderRadius: 16, backgroundColor: '#F7F8FA', flexDirection: 'row', alignItems: 'center', paddingHorizontal: 13, marginTop: 18 }, schoolIcon: { width: 37, height: 37, borderRadius: 12, backgroundColor: '#E9EDF2', alignItems: 'center', justifyContent: 'center' }, schoolCopy: { flex: 1, marginLeft: 10 }, schoolLabel: { color: '#8A95A2', fontSize: 8, fontWeight: '900', letterSpacing: .8 }, schoolValue: { color: '#4A5664', fontSize: 13, fontWeight: '800', marginTop: 3 },
  saveButton: { height: 51, borderRadius: 17, backgroundColor: '#874723', flexDirection: 'row', gap: 8, alignItems: 'center', justifyContent: 'center', marginTop: 21, shadowColor: '#874723', shadowOpacity: .2, shadowRadius: 8, shadowOffset: { width: 0, height: 3 }, elevation: 3 }, saving: { opacity: .65 }, saveText: { color: '#FFF', fontSize: 12, fontWeight: '900', letterSpacing: .7 }, logoutButton: { height: 51, borderRadius: 17, borderWidth: 1.5, borderColor: '#F0CDCF', backgroundColor: '#FFF8F8', flexDirection: 'row', gap: 9, alignItems: 'center', justifyContent: 'center', marginTop: 16 }, logoutText: { color: '#C83D42', fontSize: 12, fontWeight: '900', letterSpacing: .7 }, pressed: { opacity: .78, transform: [{ scale: .99 }] },
  securityCard: { backgroundColor: '#FFF', borderRadius: 24, padding: 18, marginTop: 16, borderWidth: 1, borderColor: '#E7EDF3' }, securityHeading: { flexDirection: 'row', alignItems: 'center', marginBottom: 10 }, securityIcon: { width: 43, height: 43, borderRadius: 14, backgroundColor: '#F7EDDD', alignItems: 'center', justifyContent: 'center', marginRight: 11 }, securityTitle: { color: '#17212B', fontSize: 15, fontWeight: '900' }, securitySubtitle: { color: '#7A8694', fontSize: 10, marginTop: 2 }, securityRow: { minHeight: 60, borderRadius: 16, flexDirection: 'row', alignItems: 'center', backgroundColor: '#F5F7FA', paddingHorizontal: 12 }, rowPressed: { backgroundColor: '#EAF2F8' }, lockIcon: { width: 37, height: 37, borderRadius: 12, backgroundColor: '#E7ECF1', alignItems: 'center', justifyContent: 'center' }, securityRowCopy: { flex: 1, marginLeft: 10 }, securityRowText: { color: '#344251', fontSize: 13, fontWeight: '800' }, securityRowHint: { color: '#8994A0', fontSize: 10, marginTop: 2 },
}, 'teacher');
