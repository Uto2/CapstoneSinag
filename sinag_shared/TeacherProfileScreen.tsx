import React, { useCallback, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { useFocusEffect, useRouter } from 'expo-router';
import { AppAlert as Alert, MobileScreen as SafeAreaView } from './mobileUI';
import { teacherCardShadow, teacherColors } from './teacherTheme';
import { teacherTabRoute, type TeacherHost } from './teacherNavigation';
import { TeacherBottomNav } from './ui/TeacherBottomNav';

type Profile = {
  id: string;
  username: string;
  first_name: string;
  last_name: string;
  role: string;
  school_code: string | null;
};

type Props = {
  host: TeacherHost;
  api: {
    get: <T = any>(url: string, config?: any) => Promise<{ data: T }>;
    patch: <T = any>(url: string, data?: any, config?: any) => Promise<{ data: T }>;
  };
  readGet?: <T = any>(url: string, options?: any) => Promise<{ data: T }>;
  readsCache?: { peek: <T = any>(url: string, options?: any) => { data: T } | undefined };
  teacher: {
    username?: string;
    first_name?: string;
    last_name?: string;
    school_code?: string | null;
  } | null;
  logout: () => Promise<void>;
  updateTeacher: (patch: {
    username?: string;
    first_name?: string;
    last_name?: string;
    school_code?: string | null;
  }) => void;
  changePasswordRoute: string;
  loginRedirectRoute: string;
};

export default function TeacherProfileScreen({
  host,
  api,
  readGet,
  readsCache,
  teacher,
  logout,
  updateTeacher,
  changePasswordRoute,
  loginRedirectRoute,
}: Props) {
  const router = useRouter();
  const [editingAccount, setEditingAccount] = useState(false);
  const cachedProfile = readsCache?.peek<Profile>('/auth/profile/')?.data;
  const [username, setUsername] = useState(teacher?.username ?? cachedProfile?.username ?? '');
  const [firstName, setFirstName] = useState(teacher?.first_name ?? cachedProfile?.first_name ?? '');
  const [lastName, setLastName] = useState(teacher?.last_name ?? cachedProfile?.last_name ?? '');
  const [schoolCode, setSchoolCode] = useState(teacher?.school_code ?? cachedProfile?.school_code ?? '');
  const [pendingReviews, setPendingReviews] = useState(() => {
    const cachedSummary = readsCache?.peek<any>('/teacher/review-queue/summary/', { params: { counts_only: 1 } })?.data;
    return Number(cachedSummary?.total_pending ?? 0);
  });
  const [loading, setLoading] = useState(() => !(teacher?.username || cachedProfile?.username));
  const [saving, setSaving] = useState(false);
  const isLoggingOut = useRef(false);

  useFocusEffect(
    useCallback(() => {
      let active = true;
      if (isLoggingOut.current) return;
      const summaryReq = readGet
        ? readGet<any>('/teacher/review-queue/summary/', { params: { counts_only: 1 }, staleTime: 30000 })
        : api.get('/teacher/review-queue/summary/', { params: { counts_only: 1 } });
      summaryReq
        .then((res) => {
          if (active && !isLoggingOut.current) {
            setPendingReviews(Number(res.data?.total_pending ?? 0));
          }
        })
        .catch(() => {});
      const profileReq = readGet
        ? readGet<Profile>('/auth/profile/', { staleTime: 60000 })
        : api.get<Profile>('/auth/profile/');
      profileReq
        .then(({ data }) => {
          if (!active || isLoggingOut.current) return;
          setUsername(data.username);
          setFirstName(data.first_name);
          setLastName(data.last_name);
          setSchoolCode(data.school_code ?? '');
          if (
            teacher?.username !== data.username ||
            teacher?.first_name !== data.first_name ||
            teacher?.last_name !== data.last_name ||
            teacher?.school_code !== (data.school_code ?? null)
          ) {
            updateTeacher({
              username: data.username,
              first_name: data.first_name,
              last_name: data.last_name,
              school_code: data.school_code,
            });
          }
        })
        .catch((error: any) => {
          if (!active || isLoggingOut.current) return;
          if (error?.response?.status !== 401) {
            Alert.alert(
              'Could not load profile',
              'Make sure the backend is running, then try again.'
            );
          }
        })
        .finally(() => {
          if (active && !isLoggingOut.current) setLoading(false);
        });
      return () => {
        active = false;
      };
    }, [api, teacher, updateTeacher])
  );

  const save = async () => {
    if (!username.trim() || !firstName.trim() || !lastName.trim()) {
      Alert.alert('Missing details', 'Complete your username, first name, and last name.');
      return;
    }
    setSaving(true);
    try {
      const { data } = await api.patch<Profile>('/auth/profile/', {
        username: username.trim(),
        first_name: firstName.trim(),
        last_name: lastName.trim(),
      });
      updateTeacher({
        username: data.username,
        first_name: data.first_name,
        last_name: data.last_name,
        school_code: data.school_code,
      });
      setEditingAccount(false);
      Alert.alert('Profile updated', 'Your changes have been saved.');
    } catch (error: any) {
      const details = error?.response?.data ?? null;
      const message =
        details?.username?.[0] ??
        details?.first_name?.[0] ??
        details?.last_name?.[0] ??
        'Your profile could not be updated.';
      Alert.alert('Could not save profile', message);
    } finally {
      setSaving(false);
    }
  };

  const confirmLogout = () => {
    if (Platform.OS === 'web') {
      isLoggingOut.current = true;
      void logout().then(() => router.replace(loginRedirectRoute as any));
      return;
    }
    Alert.alert('Log out?', 'You will return to the teacher login screen.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Log out',
        style: 'destructive',
        onPress: async () => {
          isLoggingOut.current = true;
          await logout();
          router.replace(loginRedirectRoute as any);
        },
      },
    ]);
  };

  const initials =
    `${firstName.charAt(0)}${lastName.charAt(0) || username.charAt(0) || 'T'}`.toUpperCase();

  return (
    <SafeAreaView edges={['top', 'left', 'right']} style={styles.screen}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={styles.flex}
      >
        {/* Clean Studio Top Bar */}
        <View style={styles.header}>

          <View style={{ flex: 1 }}>
            
            <Text style={styles.headerTitle}>Profile</Text>
          </View>
        </View>

        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          {loading ? (
            <ActivityIndicator
              style={styles.loader}
              size="large"
              color={teacherColors.primary}
            />
          ) : (
            <>
              {/* Cohesive Warm SINAG Educator Hero Card */}
              <View style={styles.profileHero}>
                <View style={styles.avatar}>
                  <Text style={styles.avatarText}>{initials}</Text>
                </View>
                <View style={styles.heroCopy}>
                  <Text style={styles.name}>
                    {[firstName, lastName].filter(Boolean).join(' ') || username}
                  </Text>
                  <Text style={styles.username}>@{username}</Text>
                  <View style={styles.rolePill}>
                    <MaterialIcons name="school" size={13} color={teacherColors.primary} />
                    <Text style={styles.role}>
                      TEACHER · {schoolCode || 'NO SCHOOL'}
                    </Text>
                  </View>
                </View>
              </View>

              <Text style={styles.groupLabel}>ACCOUNT</Text>
              <View style={styles.accountList}>
                {[{ label: 'Personal information', value: [firstName, lastName].filter(Boolean).join(' '), icon: 'person-outline' },
                  { label: 'Username', value: '@' + username, icon: 'alternate-email' },
                  { label: 'School code', value: schoolCode || 'Not assigned', icon: 'apartment' }].map(row => (
                  <Pressable key={row.label} disabled={row.label === 'School code'} onPress={() => setEditingAccount(true)} style={styles.accountRow} accessibilityRole="button">
                    <View style={styles.accountIcon}><MaterialIcons name={row.icon as any} size={18} color={teacherColors.primary} /></View>
                    <Text style={styles.accountLabel}>{row.label}</Text>
                    <Text numberOfLines={1} style={styles.accountValue}>{row.value}</Text>
                    <MaterialIcons name="chevron-right" size={17} color={teacherColors.primary} />
                  </Pressable>
                ))}
              </View>
              <Text style={styles.groupLabel}>SECURITY</Text>
              {/* Password & Security Card */}
              <View style={styles.securityCard}>
                <Pressable
                  onPress={() => router.push(changePasswordRoute as any)}
                  style={({ pressed }) => [
                    styles.securityRow,
                    pressed && styles.rowPressed,
                  ]}
                >
                  <View style={styles.lockIcon}>
                    <MaterialIcons
                      name="lock-reset"
                      size={20}
                      color={teacherColors.inkSecondary}
                    />
                  </View>
                  <View style={styles.securityRowCopy}>
                    <Text style={styles.securityRowText}>Change password</Text>
                  </View>
                  <MaterialIcons
                    name="chevron-right"
                    size={22}
                    color={teacherColors.inkMuted}
                  />
                </Pressable>
              </View>

              <Pressable
                onPress={confirmLogout}
                style={({ pressed }) => [
                  styles.logoutButton,
                  pressed && styles.pressed,
                ]}
              >
                <MaterialIcons name="logout" size={19} color={teacherColors.danger} />
                <Text style={styles.logoutText}>Sign out</Text>
              </Pressable>
            </>
          )}
        </ScrollView>
      </KeyboardAvoidingView>

      {editingAccount && <Modal transparent animationType="none" visible onRequestClose={() => { if (!saving) setEditingAccount(false); }}>
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={{ flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(32,18,26,0.4)', padding: 16 }}>
              <ScrollView keyboardShouldPersistTaps="handled" style={{ maxHeight: '85%' }} contentContainerStyle={styles.card}>
                <Pressable disabled={saving} accessibilityLabel="Close profile editor" onPress={() => setEditingAccount(false)} style={{ alignSelf: 'flex-end', padding: 10 }}><MaterialIcons name="close" size={24} color={teacherColors.primary} /></Pressable>
                <View style={styles.cardHeading}>
                  <View style={styles.cardHeadingIcon}>
                    <MaterialIcons name="person-outline" size={20} color={teacherColors.primary} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.cardTitle}>Personal Information</Text>
                    <Text style={styles.cardSubtitle}>
                      Shown to your students
                    </Text>
                  </View>
                </View>

                <Text style={styles.label}>Username</Text>
                <View style={styles.inputRow}>
                  <MaterialIcons
                    name="alternate-email"
                    size={19}
                    color={teacherColors.inkMuted}
                  />
                  <TextInput
                    autoCapitalize="none"
                    value={username}
                    onChangeText={setUsername}
                    style={styles.input}
                  />
                </View>

                <View style={styles.nameFields}>
                  <View style={styles.halfField}>
                    <Text style={styles.label}>First name</Text>
                    <View style={styles.inputRow}>
                      <TextInput
                        value={firstName}
                        onChangeText={setFirstName}
                        style={[styles.input, styles.nameInput]}
                      />
                    </View>
                  </View>
                  <View style={styles.halfField}>
                    <Text style={styles.label}>Last name</Text>
                    <View style={styles.inputRow}>
                      <TextInput
                        value={lastName}
                        onChangeText={setLastName}
                        style={[styles.input, styles.nameInput]}
                      />
                    </View>
                  </View>
                </View>

                <View style={styles.schoolRow}>
                  <View style={styles.schoolIcon}>
                    <MaterialIcons
                      name="apartment"
                      size={19}
                      color={teacherColors.primary}
                    />
                  </View>
                  <View style={styles.schoolCopy}>
                    <Text style={styles.schoolLabel}>SCHOOL CODE</Text>
                    <Text style={styles.schoolValue}>{schoolCode || 'Not assigned'}</Text>
                  </View>
                </View>

                <Pressable
                  disabled={saving}
                  onPress={save}
                  style={({ pressed }) => [
                    styles.saveButton,
                    saving && styles.saving,
                    pressed && styles.pressed,
                  ]}
                >
                  {saving ? (
                    <ActivityIndicator color="#FFF" />
                  ) : (
                    <>
                      <MaterialIcons name="check" size={19} color="#FFFFFF" />
                      <Text style={styles.saveText}>Save changes</Text>
                    </>
                  )}
                </Pressable>
              </ScrollView>
        </KeyboardAvoidingView>
      </Modal>}
      <TeacherBottomNav
        activeTab="profile"
        pendingReviewCount={pendingReviews}
        host={host}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  groupLabel: { marginTop: 18, marginBottom: 8, color: teacherColors.inkMuted, fontSize: 10, fontWeight: '700', letterSpacing: 1.5 },
  accountList: { backgroundColor: '#FFFFFF', borderRadius: 16, borderWidth: 1, borderColor: teacherColors.border, overflow: 'hidden' },
  accountRow: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 54, paddingHorizontal: 12, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: teacherColors.borderSubtle },
  accountIcon: { width: 30, height: 30, borderRadius: 9, backgroundColor: teacherColors.primarySoft, alignItems: 'center', justifyContent: 'center' },
  accountLabel: { color: teacherColors.ink, fontSize: 12, fontWeight: '600', flexShrink: 0 },
  accountValue: { flex: 1, textAlign: 'right', color: teacherColors.inkMuted, fontSize: 10 },
  screen: {
    flex: 1,
    backgroundColor: teacherColors.canvas,
  },
  flex: {
    flex: 1,
  },
  header: {
    minHeight: 56,
    paddingHorizontal: 16,
    paddingVertical: 8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
    backgroundColor: teacherColors.canvas,
    borderBottomWidth: 0,
    borderBottomColor: teacherColors.border,
  },
  headerEyebrow: {
    color: teacherColors.primary,
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.9,
  },
  headerTitle: {
    color: teacherColors.ink,
    fontSize: 18,
    fontWeight: '900',
  },
  headerMark: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: teacherColors.primarySoft,
    borderWidth: 1,
    borderColor: teacherColors.primaryBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  content: {
    flexGrow: 1,
    paddingHorizontal: 14,
    paddingTop: 12,
    paddingBottom: 36,
  },
  loader: {
    marginTop: 96,
  },
  profileHero: {
    minHeight: 96,
    borderRadius: 14,
    backgroundColor: teacherColors.primary,
    padding: 14,
    flexDirection: 'row',
    alignItems: 'center',
    overflow: 'hidden',
    ...teacherCardShadow,
  },
  heroOrbLarge: {
    position: 'absolute',
    width: 190,
    height: 190,
    borderRadius: 95,
    right: -60,
    top: -85,
    backgroundColor: teacherColors.gold,
    opacity: 0.25,
  },
  heroOrbSmall: {
    position: 'absolute',
    width: 85,
    height: 85,
    borderRadius: 43,
    left: -25,
    bottom: -35,
    backgroundColor: '#FFD96B',
    opacity: 0.2,
  },
  avatar: {
    width: 56,
    height: 56,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: teacherColors.surface,
    borderWidth: 3,
    borderColor: teacherColors.goldBorder,
  },
  avatarText: {
    color: teacherColors.primary,
    fontSize: 24,
    fontWeight: '900',
  },
  heroCopy: {
    flex: 1,
    marginLeft: 16,
  },
  name: {
    color: '#FFFFFF',
    fontSize: 20,
    fontWeight: '800',
  },
  username: {
    color: '#FDE68A',
    fontSize: 13,
    fontWeight: '600',
    marginTop: 2,
  },
  rolePill: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    gap: 5,
    alignItems: 'center',
    backgroundColor: teacherColors.surface,
    borderRadius: 8,
    paddingHorizontal: 9,
    paddingVertical: 4,
    marginTop: 10,
  },
  role: {
    color: teacherColors.primary,
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.4,
  },
  card: {
    backgroundColor: teacherColors.surface,
    borderRadius: 14,
    padding: 14,
    marginTop: 12,
    borderWidth: 1,
    borderColor: teacherColors.border,
    ...teacherCardShadow,
  },
  cardHeading: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 8,
  },
  cardHeadingIcon: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: teacherColors.primarySoft,
    borderWidth: 1,
    borderColor: teacherColors.primaryBorder,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 11,
  },
  cardTitle: {
    color: teacherColors.ink,
    fontSize: 16,
    fontWeight: '800',
  },
  cardSubtitle: {
    color: teacherColors.inkMuted,
    fontSize: 12,
    marginTop: 1,
  },
  label: {
    color: teacherColors.inkSecondary,
    fontSize: 12,
    fontWeight: '700',
    marginTop: 13,
    marginBottom: 6,
  },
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
  input: {
    flex: 1,
    color: teacherColors.ink,
    fontSize: 14,
    marginLeft: 8,
    paddingVertical: 10,
  },
  nameFields: {
    flexDirection: 'row',
    gap: 10,
  },
  halfField: {
    flex: 1,
  },
  nameInput: {
    marginLeft: 0,
  },
  schoolRow: {
    minHeight: 56,
    borderRadius: 14,
    backgroundColor: teacherColors.surfaceWarm,
    borderWidth: 1,
    borderColor: teacherColors.border,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 13,
    marginTop: 16,
  },
  schoolIcon: {
    width: 36,
    height: 36,
    borderRadius: 11,
    backgroundColor: teacherColors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  schoolCopy: {
    flex: 1,
    marginLeft: 10,
  },
  schoolLabel: {
    color: teacherColors.inkMuted,
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  schoolValue: {
    color: teacherColors.ink,
    fontSize: 13,
    fontWeight: '800',
    marginTop: 2,
  },
  saveButton: {
    height: 48,
    borderRadius: 13,
    backgroundColor: teacherColors.primary,
    flexDirection: 'row',
    gap: 8,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 20,
  },
  saving: {
    opacity: 0.65,
  },
  saveText: {
    color: '#FFF',
    fontSize: 13,
    fontWeight: '800',
    letterSpacing: 0.3,
  },
  securityCard: {
    backgroundColor: teacherColors.surface,
    borderRadius: 14,
    padding: 14,
    marginTop: 12,
    borderWidth: 1,
    borderColor: teacherColors.border,
    ...teacherCardShadow,
  },
  securityHeading: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 12,
  },
  securityIcon: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: teacherColors.primarySoft,
    borderWidth: 1,
    borderColor: teacherColors.primaryBorder,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 11,
  },
  securityTitle: {
    color: teacherColors.ink,
    fontSize: 16,
    fontWeight: '800',
  },
  securitySubtitle: {
    color: teacherColors.inkMuted,
    fontSize: 12,
    marginTop: 1,
  },
  securityRow: {
    minHeight: 56,
    borderRadius: 14,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: teacherColors.canvas,
    borderWidth: 1,
    borderColor: teacherColors.border,
    paddingHorizontal: 12,
  },
  rowPressed: {
    backgroundColor: teacherColors.primarySoft,
  },
  lockIcon: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: teacherColors.surfaceSubtle,
    alignItems: 'center',
    justifyContent: 'center',
  },
  securityRowCopy: {
    flex: 1,
    marginLeft: 10,
  },
  securityRowText: {
    color: teacherColors.ink,
    fontSize: 14,
    fontWeight: '700',
  },
  securityRowHint: {
    color: teacherColors.inkMuted,
    fontSize: 11,
    marginTop: 1,
  },
  logoutButton: {
    height: 48,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: teacherColors.dangerBorder,
    backgroundColor: teacherColors.dangerSoft,
    flexDirection: 'row',
    gap: 8,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 16,
  },
  logoutText: {
    color: teacherColors.danger,
    fontSize: 13,
    fontWeight: '800',
    letterSpacing: 0.4,
  },
  pressed: {
    opacity: 0.82,
    transform: [{ scale: 0.99 }],
  },
});
