import React, { useCallback, useRef, useState } from 'react';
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
import { MaterialIcons } from '@expo/vector-icons';
import { useFocusEffect, useRouter } from 'expo-router';
import { AppAlert as Alert, MobileScreen as SafeAreaView } from './mobileUI';
import { StudioBadge, teacherCardShadow, teacherColors } from './teacherTheme';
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
  api: {
    get: <T = any>(url: string, config?: any) => Promise<{ data: T }>;
    patch: <T = any>(url: string, data?: any, config?: any) => Promise<{ data: T }>;
  };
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
  api,
  teacher,
  logout,
  updateTeacher,
  changePasswordRoute,
  loginRedirectRoute,
}: Props) {
  const router = useRouter();
  const [username, setUsername] = useState(teacher?.username ?? '');
  const [firstName, setFirstName] = useState(teacher?.first_name ?? '');
  const [lastName, setLastName] = useState(teacher?.last_name ?? '');
  const [schoolCode, setSchoolCode] = useState(teacher?.school_code ?? '');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const isLoggingOut = useRef(false);

  useFocusEffect(
    useCallback(() => {
      let active = true;
      if (isLoggingOut.current) return;
      api
        .get<Profile>('/auth/profile/')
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
        .catch(async (error: any) => {
          if (!active || isLoggingOut.current) return;
          if (error?.response?.status === 401) {
            if (!isLoggingOut.current) {
              await logout();
              Alert.alert('Session expired', 'Please log in again.', [
                { text: 'OK', onPress: () => router.replace(loginRedirectRoute as any) },
              ]);
            }
          } else if (!isLoggingOut.current) {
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
    }, [api, loginRedirectRoute, logout, router, teacher, updateTeacher])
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
    <SafeAreaView style={styles.screen}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={styles.flex}
      >
        {/* Top Studio Bar */}
        <View style={styles.header}>
          <Pressable
            accessibilityLabel="Back to dashboard"
            onPress={() => (router.canGoBack() ? router.back() : router.replace('/dashboard' as any))}
            style={styles.iconButton}
          >
            <MaterialIcons name="arrow-back" size={22} color={teacherColors.ink} />
          </Pressable>
          <View style={{ flex: 1 }}>
            <Text style={styles.headerTitle}>My Profile</Text>
            <Text style={styles.headerSubtitle}>Manage your SINAG educator account</Text>
          </View>
          <View style={styles.headerMark}>
            <MaterialIcons name="verified-user" size={20} color={teacherColors.primary} />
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
                <View style={styles.heroOrbLarge} />
                <View style={styles.heroOrbSmall} />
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

              {/* Personal Info Card */}
              <View style={styles.card}>
                <View style={styles.cardHeading}>
                  <View style={styles.cardHeadingIcon}>
                    <MaterialIcons name="person-outline" size={20} color={teacherColors.primary} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.cardTitle}>Personal Information</Text>
                    <Text style={styles.cardSubtitle}>
                      Update how your name appears to enrolled learners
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
                  <StudioBadge label="VERIFIED" tone="gold" icon="lock-outline" />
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
              </View>

              {/* Password & Security Card */}
              <View style={styles.securityCard}>
                <View style={styles.securityHeading}>
                  <View style={styles.securityIcon}>
                    <MaterialIcons name="shield" size={20} color={teacherColors.primary} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.securityTitle}>Password & Security</Text>
                    <Text style={styles.securitySubtitle}>
                      Keep your teacher account protected
                    </Text>
                  </View>
                </View>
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
                    <Text style={styles.securityRowHint}>
                      Update your account password
                    </Text>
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
                <Text style={styles.logoutText}>LOG OUT</Text>
              </Pressable>
            </>
          )}
        </ScrollView>
      </KeyboardAvoidingView>

      <TeacherBottomNav
        activeTab="profile"
        onSelectTab={(nextTab) => {
          if (nextTab === 'today') {
            router.replace({ pathname: '/dashboard', params: { tab: 'today' } } as any);
          } else if (nextTab === 'classes') {
            router.replace({ pathname: '/dashboard', params: { tab: 'classes' } } as any);
          } else if (nextTab === 'review') {
            router.replace('/review-queue' as any);
          }
        }}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: teacherColors.canvas,
  },
  flex: {
    flex: 1,
  },
  header: {
    paddingHorizontal: 20,
    paddingVertical: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: teacherColors.surface,
    borderBottomWidth: 1,
    borderBottomColor: teacherColors.border,
  },
  iconButton: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: teacherColors.surfaceSubtle,
  },
  headerTitle: {
    color: teacherColors.ink,
    fontSize: 18,
    fontWeight: '800',
  },
  headerSubtitle: {
    color: teacherColors.inkMuted,
    fontSize: 11,
    marginTop: 1,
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
    paddingHorizontal: 20,
    paddingTop: 18,
    paddingBottom: 42,
  },
  loader: {
    marginTop: 96,
  },
  profileHero: {
    minHeight: 116,
    borderRadius: 22,
    backgroundColor: teacherColors.primary,
    padding: 20,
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
    backgroundColor: '#D97706',
    opacity: 0.28,
  },
  heroOrbSmall: {
    position: 'absolute',
    width: 85,
    height: 85,
    borderRadius: 43,
    left: -25,
    bottom: -35,
    backgroundColor: '#FDE68A',
    opacity: 0.2,
  },
  avatar: {
    width: 72,
    height: 72,
    borderRadius: 22,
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
    borderRadius: 20,
    padding: 20,
    marginTop: 16,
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
    borderRadius: 20,
    padding: 18,
    marginTop: 16,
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
