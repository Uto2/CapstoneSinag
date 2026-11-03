import TeacherStruggleAlerts from './TeacherStruggleAlerts';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Modal,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import {
  AppAlert as Alert,
  Entrance,
  LightArt,
  MobileScreen as SafeAreaView,
  SheetBackdrop,
} from './mobileUI';
import { useReadRefresh } from './useReadRefresh';
import {
  gradePalette,
  StudioBadge,
  StudioKpiCard,
  StudioProgressBar,
  teacherCardShadow,
  teacherColors,
} from './teacherTheme';
import { TeacherBottomNav } from './ui/TeacherBottomNav';

export type Classroom = {
  id: string;
  name: string;
  grade_level: number;
  invite_code: string;
  student_count: number;
  current_quest?: string | null;
  quest_progress?: number | null;
  term1_locked: boolean;
  term2_locked: boolean;
  term3_locked: boolean;
};

type TeacherIdentity = {
  username?: string;
  first_name?: string;
  last_name?: string;
  school_code?: string | null;
} | null;

type Props = {
  api: {
    get: (url: string, config?: any) => Promise<{ data: any }>;
    post: (url: string, data?: any, config?: any) => Promise<{ data: any }>;
  };
  readGet: (url: string, options?: any) => Promise<{ data: any }>;
  readsCache: {
    peek: <T = any>(url: string) => { data: T } | undefined;
  };
  teacher: TeacherIdentity;
  logout: () => Promise<void>;
  classRoutePrefix: string;
  profileRoute: string;
  reviewQueueRoute: string;
  loginRedirectRoute: string;
};

export default function TeacherDashboardScreen({
  api,
  readGet,
  readsCache,
  teacher,
  logout,
  classRoutePrefix,
  profileRoute,
  reviewQueueRoute,
  loginRedirectRoute,
}: Props) {
  const router = useRouter();
  const { tab } = useLocalSearchParams<{ tab?: string }>();
  const [dashboardTab, setDashboardTab] = useState<'today' | 'classes'>(
    tab === 'classes' ? 'classes' : 'today',
  );
  const [classes, setClasses] = useState<Classroom[]>([]);
  const [pendingReviews, setPendingReviews] = useState(0);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [gradeFilter, setGradeFilter] = useState<number | 'all'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [copiedCode, setCopiedCode] = useState<string | null>(null);

  useEffect(() => {
    if (tab === 'classes' || tab === 'today') {
      setDashboardTab(tab);
    }
  }, [tab]);

  const [showCreate, setShowCreate] = useState(false);
  const [name, setName] = useState('');
  const [grade, setGrade] = useState('');
  const [saving, setSaving] = useState(false);
  const sequence = useRef(0);

  const loadClasses = useCallback(
    async (quiet = false) => {
      const request = ++sequence.current;
      const cached = readsCache.peek<Classroom[] | { results: Classroom[] }>('/classes/');
      if (cached) {
        setClasses(Array.isArray(cached.data) ? cached.data : cached.data.results);
      }
      if (!quiet) setLoading(!cached);
      api
        .get('/teacher/review-queue/summary/')
        .then((res) => {
          if (request === sequence.current) {
            setPendingReviews(Number(res.data?.total_pending ?? 0));
          }
        })
        .catch(() => {});
      try {
        const response = await readGet('/classes/', { force: quiet, staleTime: 60000 });
        if (request === sequence.current) {
          setClasses(response.data.results ?? response.data);
        }
      } catch (error: any) {
        if (request !== sequence.current) return;
        if ([401, 403, 404].includes(error.response?.status)) setClasses([]);
        if (error.response?.status === 401) {
          await logout();
          Alert.alert('Session expired', 'Please log in again.', [
            { text: 'OK', onPress: () => router.replace(loginRedirectRoute as any) },
          ]);
        } else {
          Alert.alert(
            'Could not load classes',
            error.response?.data?.detail ?? 'Check that the SINAG backend is running.'
          );
        }
      } finally {
        if (request === sequence.current) {
          setLoading(false);
          setRefreshing(false);
        }
      }
    },
    [api, loginRedirectRoute, logout, readGet, readsCache, router]
  );

  useReadRefresh(
    useCallback(() => {
      void loadClasses();
      return () => {
        sequence.current += 1;
      };
    }, [loadClasses])
  );

  const createClass = async () => {
    const gradeNumber = Number(grade);
    if (!name.trim() || ![7, 8, 9, 10].includes(gradeNumber)) {
      Alert.alert('Invalid class', 'Enter a class name and choose a grade level from 7 to 10.');
      return;
    }
    setSaving(true);
    try {
      await api.post('/classes/', { name: name.trim(), grade_level: gradeNumber });
      setName('');
      setGrade('');
      setShowCreate(false);
      await loadClasses(true);
    } catch (error: any) {
      Alert.alert(
        'Could not create class',
        error.response?.data?.detail ?? 'Please check the class details.'
      );
    } finally {
      setSaving(false);
    }
  };

  const shareInviteCode = async (item: Classroom) => {
    const code = item.invite_code || '';
    if (!code) return;
    setCopiedCode(code);
    setTimeout(() => {
      setCopiedCode((current) => (current === code ? null : current));
    }, 2200);
    if (Platform.OS === 'web' && typeof navigator !== 'undefined' && navigator.clipboard) {
      try {
        await navigator.clipboard.writeText(code);
        return;
      } catch {}
    }
    try {
      await Share.share({
        message: `Join ${item.name} (Grade ${item.grade_level} Mathematics) on SINAG with invite code: ${code}`,
        title: `${item.name} Invite Code`,
      });
    } catch {}
  };

  const firstName = teacher?.first_name || teacher?.username || 'Teacher';
  const lastName = teacher?.last_name || '';
  const displayName = [firstName, lastName].filter(Boolean).join(' ');
  const initials = `${firstName.charAt(0)}${lastName.charAt(0) || firstName.charAt(1) || ''}`.toUpperCase();

  const totalLearners = useMemo(
    () => classes.reduce((sum, c) => sum + Number(c.student_count ?? 0), 0),
    [classes]
  );

  const filteredClasses = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return classes.filter((item) => {
      if (gradeFilter !== 'all' && Number(item.grade_level) !== gradeFilter) return false;
      if (!q) return true;
      return (
        item.name.toLowerCase().includes(q) ||
        String(item.invite_code || '').toLowerCase().includes(q) ||
        `grade ${item.grade_level}`.includes(q)
      );
    });
  }, [classes, gradeFilter, searchQuery]);

  const listHeader = (
    <View>
      {/* Top Educator Studio Bar */}
      <View style={styles.topBar}>
        <View style={styles.brandGroup}>
          <View style={styles.brandEmblem}>
            <MaterialIcons name="wb-sunny" size={19} color={teacherColors.primary} />
          </View>
          <View>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <Text style={styles.brand}>SINAG</Text>
              <View style={styles.studioPill}>
                <Text style={styles.studioPillText}>EDUCATOR</Text>
              </View>
            </View>
            <Text style={styles.brandSub}>DepEd MATATAG Math Studio</Text>
          </View>
        </View>

        <View style={styles.topRightActions}>
          <Pressable
            accessibilityLabel="Open AI review queue"
            onPress={() => router.replace(reviewQueueRoute as any)}
            style={({ pressed }) => [
              styles.reviewIconBtn,
              pendingReviews > 0 && styles.reviewIconBtnActive,
              pressed && styles.pressed,
            ]}
          >
            <MaterialIcons
              name="fact-check"
              size={21}
              color={pendingReviews > 0 ? teacherColors.ai : teacherColors.inkSecondary}
            />
            {pendingReviews > 0 && (
              <View style={styles.badge}>
                <Text style={styles.badgeText}>{pendingReviews > 99 ? '99+' : pendingReviews}</Text>
              </View>
            )}
          </Pressable>

          <Pressable
            accessibilityLabel="Edit profile"
            onPress={() => router.replace(profileRoute as any)}
            style={({ pressed }) => [styles.profileChip, pressed && styles.pressed]}
          >
            <View style={styles.avatar}>
              <Text style={styles.avatarText}>{initials}</Text>
            </View>
            <MaterialIcons name="expand-more" size={18} color={teacherColors.inkSecondary} />
          </Pressable>
        </View>
      </View>

      {/* Top Glowing Learner Struggle & Priority Notification Bell Bar */}
      <TeacherStruggleAlerts
        api={api}
        viewerId={teacher?.username ? `${teacher?.school_code || ''}:${teacher.username}` : ''}
        onReview={() => router.replace(reviewQueueRoute as any)}
      />

      {dashboardTab === 'today' && (
        <>
          {/* Welcome Hero Banner */}
          <Entrance>
            <View style={styles.heroCard}>
              <View style={styles.heroTopRow}>
                <View style={{ flex: 1 }}>
                  <StudioBadge label="TEACHER COMMAND CENTER" tone="primary" icon="school" />
                  <Text style={styles.welcome}>Welcome back, {displayName}!</Text>
                  <Text style={styles.intro}>
                    Manage your DepEd MATATAG curriculum modules, co-design lessons with SINAG AI, and monitor learner mastery.
                  </Text>
                </View>
                <LightArt kind="teacher" size={92} />
              </View>

              <View style={styles.heroActionRow}>
                <Pressable
                  onPress={() => setShowCreate(true)}
                  style={({ pressed }) => [styles.primaryButton, pressed && styles.pressed]}
                >
                  <MaterialIcons name="add-circle-outline" size={20} color="#FFF" />
                  <Text style={styles.primaryButtonText}>Create class</Text>
                </Pressable>

                <Pressable
                  onPress={() => router.replace(reviewQueueRoute as any)}
                  style={({ pressed }) => [
                    styles.aiQueueHeroBtn,
                    pendingReviews > 0 && styles.aiQueueHeroBtnPending,
                    pressed && styles.pressed,
                  ]}
                >
                  <MaterialIcons
                    name="auto-awesome"
                    size={17}
                    color={pendingReviews > 0 ? teacherColors.ai : teacherColors.inkSecondary}
                  />
                  <Text
                    style={[
                      styles.aiQueueHeroBtnText,
                      pendingReviews > 0 && { color: teacherColors.ai },
                    ]}
                  >
                    {pendingReviews > 0
                      ? `${pendingReviews} AI draft${pendingReviews === 1 ? '' : 's'} pending approval`
                      : 'AI Review Studio'}
                  </Text>
                  <MaterialIcons
                    name="chevron-right"
                    size={18}
                    color={pendingReviews > 0 ? teacherColors.ai : teacherColors.inkMuted}
                  />
                </Pressable>
              </View>
            </View>
          </Entrance>

          {/* 3-Column KPI Strip */}
          <View style={styles.kpiRow}>
            <StudioKpiCard
              label="Active Classes"
              value={classes.length}
              subtitle="Grades 7–10"
              icon="class"
              tone="primary"
              onPress={() => setDashboardTab('classes')}
            />
            <StudioKpiCard
              label="Total Learners"
              value={totalLearners}
              subtitle="Enrolled roster"
              icon="groups"
              tone="success"
              onPress={() => setDashboardTab('classes')}
            />
            <StudioKpiCard
              label="AI Review Queue"
              value={pendingReviews}
              subtitle={pendingReviews > 0 ? 'Needs approval' : 'All reviewed'}
              icon="auto-awesome"
              tone={pendingReviews > 0 ? 'ai' : 'neutral'}
              onPress={() => router.replace(reviewQueueRoute as any)}
            />
          </View>
        </>
      )}

      {/* Section Header + Grade Filter Bar */}
      <View style={styles.sectionHeader}>
        <View style={{ flex: 1 }}>
          <Text style={styles.sectionTitle}>
            {dashboardTab === 'classes' ? `All Classes (${classes.length})` : 'Your Active Classes'}
          </Text>
          <Text style={styles.sectionSub}>
            Tap any class card to manage curriculum, homework, roster & BKT analytics
          </Text>
        </View>
        {dashboardTab === 'classes' && (
          <Pressable
            onPress={() => setShowCreate(true)}
            style={({ pressed }) => [
              styles.primaryButton,
              { paddingHorizontal: 14, paddingVertical: 10 },
              pressed && styles.pressed,
            ]}
          >
            <MaterialIcons name="add-circle-outline" size={18} color="#FFF" />
            <Text style={[styles.primaryButtonText, { fontSize: 13 }]}>New Class</Text>
          </Pressable>
        )}
      </View>

      {classes.length > 0 && (
        <View style={styles.filterSection}>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.gradeFilterRow}
          >
            {(['all', 7, 8, 9, 10] as const).map((lvl) => {
              const active = gradeFilter === lvl;
              const count =
                lvl === 'all'
                  ? classes.length
                  : classes.filter((c) => Number(c.grade_level) === lvl).length;
              return (
                <Pressable
                  key={String(lvl)}
                  onPress={() => setGradeFilter(lvl)}
                  style={[styles.filterChip, active && styles.filterChipActive]}
                >
                  <Text style={[styles.filterChipText, active && styles.filterChipTextActive]}>
                    {lvl === 'all' ? `All Grades (${count})` : `Grade ${lvl} (${count})`}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>

          {(classes.length > 2 || dashboardTab === 'classes') && (
            <View style={styles.searchBar}>
              <MaterialIcons name="search" size={19} color={teacherColors.inkMuted} />
              <TextInput
                placeholder="Search class name or invite code..."
                placeholderTextColor={teacherColors.inkMuted}
                value={searchQuery}
                onChangeText={setSearchQuery}
                style={styles.searchInput}
              />
              {searchQuery.length > 0 && (
                <Pressable onPress={() => setSearchQuery('')} hitSlop={8}>
                  <MaterialIcons name="close" size={18} color={teacherColors.inkMuted} />
                </Pressable>
              )}
            </View>
          )}
        </View>
      )}
    </View>
  );

  const addAnotherClass = (
    <Pressable
      onPress={() => setShowCreate(true)}
      style={({ pressed }) => [styles.addCard, pressed && styles.pressed]}
    >
      <View style={styles.addIcon}>
        <MaterialIcons name="add" size={26} color={teacherColors.primary} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={styles.addCardTitle}>Add Another Class</Text>
        <Text style={styles.addCardText}>
          Preloads official DepEd MATATAG starter modules & SLM quizzes automatically
        </Text>
      </View>
      <MaterialIcons name="arrow-forward-ios" size={16} color={teacherColors.primary} />
    </Pressable>
  );

  return (
    <SafeAreaView style={styles.screen}>
      {loading ? (
        <View style={styles.loadingWrap}>
          {listHeader}
          <ActivityIndicator style={styles.loader} size="large" color={teacherColors.primary} />
        </View>
      ) : (
        <FlatList
          data={filteredClasses}
          keyExtractor={(item) => item.id}
          ListHeaderComponent={listHeader}
          ListFooterComponent={addAnotherClass}
          ListEmptyComponent={
            <View style={styles.empty}>
              <View style={styles.emptyIconCircle}>
                <MaterialIcons name="school" size={32} color={teacherColors.primary} />
              </View>
              <Text style={styles.emptyTitle}>
                {classes.length === 0 ? 'No active classes yet' : 'No matching classes'}
              </Text>
              <Text style={styles.emptyText}>
                {classes.length === 0
                  ? 'Create your first class to preload official DepEd MATATAG modules and invite students.'
                  : 'Try clearing your grade filter or search query.'}
              </Text>
            </View>
          }
          contentContainerStyle={styles.list}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              tintColor={teacherColors.primary}
              onRefresh={() => {
                setRefreshing(true);
                void loadClasses(true);
              }}
            />
          }
          renderItem={({ item }) => {
            const progress = Math.max(0, Math.min(100, item.quest_progress ?? 0));
            const hasQuest = Boolean(item.current_quest);
            const gPalette = gradePalette(item.grade_level);
            const isCopied = copiedCode === item.invite_code;

            return (
              <Pressable
                onPress={() => router.push(`${classRoutePrefix}/${item.id}` as any)}
                style={({ pressed }) => [styles.classCard, pressed && styles.pressed]}
              >
                {/* Top Row: Grade Badge + Invite Code Pill + Student Count */}
                <View style={styles.cardTopRow}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                    <View
                      style={[
                        styles.gradePill,
                        { backgroundColor: gPalette.bg, borderColor: gPalette.border },
                      ]}
                    >
                      <Text style={[styles.gradePillText, { color: gPalette.text }]}>
                        {gPalette.label}
                      </Text>
                    </View>

                    {item.invite_code ? (
                      <Pressable
                        onPress={(e) => {
                          e.stopPropagation?.();
                          void shareInviteCode(item);
                        }}
                        style={[styles.invitePill, isCopied && styles.invitePillCopied]}
                      >
                        <MaterialIcons
                          name={isCopied ? 'check' : 'content-copy'}
                          size={12}
                          color={isCopied ? teacherColors.success : teacherColors.inkSecondary}
                        />
                        <Text
                          style={[
                            styles.invitePillText,
                            isCopied && { color: teacherColors.success },
                          ]}
                        >
                          {isCopied ? 'COPIED!' : `CODE: ${item.invite_code}`}
                        </Text>
                      </Pressable>
                    ) : null}
                  </View>

                  <View style={styles.studentCountChip}>
                    <MaterialIcons name="people-outline" size={16} color={teacherColors.inkSecondary} />
                    <Text style={styles.studentCountText}>{item.student_count ?? 0} Students</Text>
                  </View>
                </View>

                {/* Class Title & Term Status Strip */}
                <Text style={styles.className}>{item.name}</Text>

                <View style={styles.termStatusStrip}>
                  {[1, 2, 3].map((termNum) => {
                    const locked = Boolean((item as any)[`term${termNum}_locked`]);
                    return (
                      <View
                        key={termNum}
                        style={[
                          styles.termMiniPill,
                          locked ? styles.termMiniPillLocked : styles.termMiniPillOpen,
                        ]}
                      >
                        <MaterialIcons
                          name={locked ? 'lock-outline' : 'check-circle-outline'}
                          size={12}
                          color={locked ? teacherColors.warning : teacherColors.success}
                        />
                        <Text
                          style={[
                            styles.termMiniText,
                            { color: locked ? teacherColors.warning : teacherColors.success },
                          ]}
                        >
                          Term {termNum} {locked ? 'Locked' : 'Open'}
                        </Text>
                      </View>
                    );
                  })}
                </View>

                {/* Quest Progress Box */}
                <View style={styles.questProgressBox}>
                  <View style={styles.progressLabels}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flex: 1 }}>
                      <MaterialIcons
                        name={hasQuest ? 'assignment-turned-in' : 'menu-book'}
                        size={15}
                        color={teacherColors.primary}
                      />
                      <Text style={styles.questText} numberOfLines={1}>
                        Current Quest: {item.current_quest || 'No quest assigned'}
                      </Text>
                    </View>
                    <Text style={styles.progressPercentText}>
                      {hasQuest ? `${Math.round(progress)}%` : '—'}
                    </Text>
                  </View>
                  <StudioProgressBar
                    value={hasQuest ? progress : 0}
                    tone={progress >= 80 ? 'success' : 'primary'}
                    height={7}
                  />
                </View>

                {/* Card Footer */}
                <View style={styles.cardFooter}>
                  <View style={styles.learnerStack}>
                    {[0, 1, 2]
                      .slice(0, Math.min(item.student_count ?? 0, 3))
                      .map((student) => (
                        <View
                          key={student}
                          style={[styles.miniAvatar, { marginLeft: student ? -8 : 0 }]}
                        >
                          <MaterialIcons name="person" size={14} color={teacherColors.primary} />
                        </View>
                      ))}
                    {(item.student_count ?? 0) > 3 && (
                      <View style={[styles.moreStudents, { marginLeft: -8 }]}>
                        <Text style={styles.moreText}>+{item.student_count - 3}</Text>
                      </View>
                    )}
                    {(item.student_count ?? 0) === 0 && (
                      <Text style={styles.noStudentsHint}>Share invite code to enroll learners</Text>
                    )}
                  </View>

                  <View style={styles.viewButton}>
                    <Text style={styles.viewButtonText}>View class</Text>
                    <MaterialIcons name="arrow-forward" size={15} color={teacherColors.primary} />
                  </View>
                </View>
              </Pressable>
            );
          }}
        />
      )}

      {/* Create Class Modal */}
      <Modal
        animationType="fade"
        transparent
        visible={showCreate}
        onRequestClose={() => setShowCreate(false)}
      >
        <SheetBackdrop style={styles.overlay}>
          <ScrollView contentContainerStyle={styles.modalCenter} keyboardShouldPersistTaps="handled">
            <View style={styles.modalCard}>
              <View style={styles.modalHeader}>
                <View style={{ flex: 1 }}>
                  <StudioBadge label="NEW CLASSROOM" tone="primary" icon="add-business" />
                  <Text style={styles.modalTitle}>Create a class</Text>
                  <Text style={styles.modalText}>
                    A unique invite code and official DepEd MATATAG starter modules will be prepared automatically.
                  </Text>
                </View>
                <Pressable onPress={() => setShowCreate(false)} style={styles.modalCloseBtn}>
                  <MaterialIcons name="close" size={22} color={teacherColors.inkSecondary} />
                </Pressable>
              </View>

              <Text style={styles.label}>Class name</Text>
              <TextInput
                placeholder="e.g. Grade 8 - Rizal"
                placeholderTextColor={teacherColors.inkMuted}
                style={styles.input}
                value={name}
                onChangeText={setName}
              />

              <Text style={styles.label}>Grade level (DepEd JHS Mathematics)</Text>
              <View style={styles.gradeOptions}>
                {[7, 8, 9, 10].map((level) => {
                  const selected = grade === String(level);
                  const gp = gradePalette(level);
                  return (
                    <Pressable
                      key={level}
                      accessibilityRole="radio"
                      accessibilityState={{ selected }}
                      onPress={() => setGrade(String(level))}
                      style={({ pressed }) => [
                        styles.gradeOption,
                        selected && styles.gradeOptionSelected,
                        pressed && styles.pressed,
                      ]}
                    >
                      <View
                        style={[
                          styles.gradeDot,
                          { backgroundColor: selected ? teacherColors.primary : gp.accent },
                        ]}
                      />
                      <Text
                        style={[
                          styles.gradeOptionText,
                          selected && styles.gradeOptionTextSelected,
                        ]}
                      >
                        Grade {level}
                      </Text>
                      {selected && (
                        <MaterialIcons name="check-circle" size={18} color={teacherColors.primary} />
                      )}
                    </Pressable>
                  );
                })}
              </View>

              <Pressable
                disabled={saving}
                onPress={createClass}
                style={({ pressed }) => [
                  styles.createButton,
                  saving && { opacity: 0.6 },
                  pressed && styles.pressed,
                ]}
              >
                {saving ? (
                  <ActivityIndicator color="#FFF" />
                ) : (
                  <>
                    <MaterialIcons name="check" size={19} color="#FFF" />
                    <Text style={styles.primaryButtonText}>Create class</Text>
                  </>
                )}
              </Pressable>
            </View>
          </ScrollView>
        </SheetBackdrop>
      </Modal>

      <TeacherBottomNav
        activeTab={dashboardTab}
        pendingReviewCount={pendingReviews}
        onSelectTab={(nextTab) => {
          if (nextTab === 'today' || nextTab === 'classes') {
            setDashboardTab(nextTab);
          } else if (nextTab === 'review') {
            router.replace(reviewQueueRoute as any);
          } else if (nextTab === 'profile') {
            router.replace(profileRoute as any);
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
  list: {
    paddingBottom: 42,
  },
  loadingWrap: {
    flex: 1,
  },
  loader: {
    marginTop: 48,
  },
  topBar: {
    minHeight: 68,
    paddingHorizontal: 20,
    paddingVertical: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: teacherColors.surface,
    borderBottomWidth: 1,
    borderBottomColor: teacherColors.border,
  },
  brandGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
  },
  brandEmblem: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: teacherColors.primarySoft,
    borderWidth: 1,
    borderColor: teacherColors.primaryBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  brand: {
    color: teacherColors.ink,
    fontSize: 19,
    fontWeight: '900',
    letterSpacing: 0.6,
  },
  studioPill: {
    backgroundColor: teacherColors.primarySoft,
    borderWidth: 1,
    borderColor: teacherColors.primaryBorder,
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 6,
  },
  studioPillText: {
    color: teacherColors.primary,
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  brandSub: {
    color: teacherColors.inkMuted,
    fontSize: 11,
    fontWeight: '600',
    marginTop: 1,
  },
  topRightActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  reviewIconBtn: {
    width: 42,
    height: 42,
    borderRadius: 13,
    backgroundColor: teacherColors.surfaceSubtle,
    borderWidth: 1,
    borderColor: teacherColors.border,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  reviewIconBtnActive: {
    backgroundColor: teacherColors.aiSoft,
    borderColor: teacherColors.aiBorder,
  },
  badge: {
    position: 'absolute',
    top: -4,
    right: -4,
    minWidth: 19,
    height: 19,
    borderRadius: 10,
    backgroundColor: teacherColors.danger,
    paddingHorizontal: 5,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: teacherColors.surface,
  },
  badgeText: {
    color: '#FFF',
    fontSize: 10,
    fontWeight: '900',
  },
  profileChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingLeft: 4,
    paddingRight: 8,
    paddingVertical: 4,
    borderRadius: 999,
    backgroundColor: teacherColors.surfaceSubtle,
    borderWidth: 1,
    borderColor: teacherColors.border,
  },
  avatar: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: teacherColors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: {
    color: '#FFF',
    fontSize: 12,
    fontWeight: '800',
  },
  heroCard: {
    marginHorizontal: 20,
    marginTop: 18,
    padding: 20,
    borderRadius: 22,
    backgroundColor: teacherColors.surface,
    borderWidth: 1,
    borderColor: teacherColors.border,
    ...teacherCardShadow,
  },
  heroTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  welcome: {
    color: teacherColors.ink,
    fontSize: 23,
    lineHeight: 29,
    fontWeight: '800',
    marginTop: 8,
  },
  intro: {
    color: teacherColors.inkSecondary,
    fontSize: 13,
    lineHeight: 20,
    marginTop: 5,
  },
  heroActionRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 10,
    marginTop: 16,
    paddingTop: 16,
    borderTopWidth: 1,
    borderTopColor: teacherColors.surfaceSubtle,
  },
  primaryButton: {
    height: 44,
    paddingHorizontal: 18,
    borderRadius: 13,
    backgroundColor: teacherColors.primary,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  primaryButtonText: {
    color: '#FFF',
    fontSize: 13,
    fontWeight: '800',
    letterSpacing: 0.2,
  },
  aiQueueHeroBtn: {
    height: 44,
    paddingHorizontal: 14,
    borderRadius: 13,
    backgroundColor: teacherColors.surfaceSubtle,
    borderWidth: 1,
    borderColor: teacherColors.border,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  aiQueueHeroBtnPending: {
    backgroundColor: teacherColors.aiSoft,
    borderColor: teacherColors.aiBorder,
  },
  aiQueueHeroBtnText: {
    color: teacherColors.inkSecondary,
    fontSize: 12,
    fontWeight: '700',
  },
  kpiRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    paddingHorizontal: 20,
    marginTop: 14,
  },
  sectionHeader: {
    paddingHorizontal: 20,
    marginTop: 22,
    marginBottom: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  sectionTitle: {
    color: teacherColors.ink,
    fontSize: 18,
    fontWeight: '800',
  },
  sectionSub: {
    color: teacherColors.inkMuted,
    fontSize: 12,
    marginTop: 2,
  },
  filterSection: {
    marginBottom: 14,
    gap: 10,
  },
  gradeFilterRow: {
    paddingHorizontal: 20,
    gap: 8,
  },
  filterChip: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 999,
    backgroundColor: teacherColors.surface,
    borderWidth: 1,
    borderColor: teacherColors.border,
  },
  filterChipActive: {
    backgroundColor: teacherColors.primary,
    borderColor: teacherColors.primary,
  },
  filterChipText: {
    color: teacherColors.inkSecondary,
    fontSize: 12,
    fontWeight: '700',
  },
  filterChipTextActive: {
    color: '#FFF',
  },
  searchBar: {
    marginHorizontal: 20,
    height: 44,
    borderRadius: 13,
    backgroundColor: teacherColors.surface,
    borderWidth: 1,
    borderColor: teacherColors.border,
    paddingHorizontal: 13,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  searchInput: {
    flex: 1,
    fontSize: 13,
    color: teacherColors.ink,
    paddingVertical: 8,
  },
  classCard: {
    marginHorizontal: 20,
    marginBottom: 14,
    padding: 18,
    borderRadius: 20,
    backgroundColor: teacherColors.surface,
    borderWidth: 1,
    borderColor: teacherColors.border,
    ...teacherCardShadow,
  },
  cardTopRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  gradePill: {
    borderRadius: 8,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  gradePillText: {
    fontSize: 12,
    fontWeight: '800',
    letterSpacing: 0.3,
  },
  invitePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 8,
    backgroundColor: teacherColors.surfaceSubtle,
    borderWidth: 1,
    borderColor: teacherColors.border,
  },
  invitePillCopied: {
    backgroundColor: teacherColors.successSoft,
    borderColor: teacherColors.successBorder,
  },
  invitePillText: {
    color: teacherColors.inkSecondary,
    fontSize: 12,
    fontWeight: '700',
    letterSpacing: 0.3,
  },
  studentCountChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  studentCountText: {
    color: teacherColors.inkSecondary,
    fontSize: 12,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  className: {
    color: teacherColors.ink,
    fontSize: 20,
    lineHeight: 26,
    fontWeight: '800',
    marginTop: 12,
  },
  termStatusStrip: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: 10,
  },
  termMiniPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
    borderWidth: 1,
  },
  termMiniPillOpen: {
    backgroundColor: teacherColors.successSoft,
    borderColor: teacherColors.successBorder,
  },
  termMiniPillLocked: {
    backgroundColor: teacherColors.warningSoft,
    borderColor: teacherColors.warningBorder,
  },
  termMiniText: {
    fontSize: 11,
    fontWeight: '700',
  },
  questProgressBox: {
    marginTop: 14,
    padding: 12,
    borderRadius: 13,
    backgroundColor: teacherColors.surfaceWarm,
    borderWidth: 1,
    borderColor: teacherColors.border,
    gap: 8,
  },
  progressLabels: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  questText: {
    color: teacherColors.inkSecondary,
    fontSize: 12,
    fontWeight: '600',
    flex: 1,
  },
  progressPercentText: {
    color: teacherColors.ink,
    fontSize: 12,
    fontWeight: '800',
  },
  cardFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 14,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: teacherColors.surfaceSubtle,
  },
  learnerStack: {
    minHeight: 30,
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
  },
  miniAvatar: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: teacherColors.primarySoft,
    borderWidth: 2,
    borderColor: teacherColors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  moreStudents: {
    minWidth: 32,
    height: 28,
    paddingHorizontal: 6,
    borderRadius: 14,
    backgroundColor: teacherColors.surfaceSubtle,
    borderWidth: 2,
    borderColor: teacherColors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  moreText: {
    color: teacherColors.inkSecondary,
    fontSize: 10,
    fontWeight: '800',
  },
  noStudentsHint: {
    color: teacherColors.inkMuted,
    fontSize: 11,
    fontStyle: 'italic',
  },
  viewButton: {
    height: 36,
    borderRadius: 10,
    backgroundColor: teacherColors.primarySoft,
    borderWidth: 1,
    borderColor: teacherColors.primaryBorder,
    paddingHorizontal: 13,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  viewButtonText: {
    color: teacherColors.primary,
    fontSize: 12,
    fontWeight: '800',
  },
  empty: {
    marginHorizontal: 20,
    marginBottom: 14,
    padding: 28,
    alignItems: 'center',
    backgroundColor: teacherColors.surface,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: teacherColors.border,
  },
  emptyIconCircle: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: teacherColors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  emptyTitle: {
    color: teacherColors.ink,
    fontSize: 17,
    fontWeight: '800',
  },
  emptyText: {
    color: teacherColors.inkSecondary,
    fontSize: 13,
    textAlign: 'center',
    marginTop: 6,
    lineHeight: 19,
  },
  addCard: {
    marginHorizontal: 20,
    marginTop: 4,
    padding: 18,
    borderRadius: 20,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: teacherColors.borderStrong,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    backgroundColor: teacherColors.surface,
  },
  addIcon: {
    width: 48,
    height: 48,
    borderRadius: 14,
    backgroundColor: teacherColors.primarySoft,
    borderWidth: 1,
    borderColor: teacherColors.primaryBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  addCardTitle: {
    color: teacherColors.ink,
    fontSize: 15,
    fontWeight: '800',
  },
  addCardText: {
    color: teacherColors.inkSecondary,
    fontSize: 12,
    marginTop: 2,
    lineHeight: 17,
  },
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(28, 25, 23, 0.55)',
  },
  modalCenter: {
    flexGrow: 1,
    justifyContent: 'center',
    padding: 20,
  },
  modalCard: {
    width: '100%',
    maxWidth: 440,
    alignSelf: 'center',
    backgroundColor: teacherColors.surface,
    borderRadius: 24,
    padding: 22,
    borderWidth: 1,
    borderColor: teacherColors.border,
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 16,
    gap: 12,
  },
  modalCloseBtn: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: teacherColors.surfaceSubtle,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalTitle: {
    color: teacherColors.ink,
    fontSize: 20,
    fontWeight: '800',
    marginTop: 8,
  },
  modalText: {
    color: teacherColors.inkSecondary,
    fontSize: 13,
    lineHeight: 19,
    marginTop: 4,
  },
  label: {
    color: teacherColors.ink,
    fontSize: 13,
    fontWeight: '700',
    marginBottom: 8,
    marginTop: 12,
  },
  input: {
    height: 48,
    backgroundColor: teacherColors.canvas,
    borderWidth: 1,
    borderColor: teacherColors.border,
    borderRadius: 13,
    paddingHorizontal: 14,
    color: teacherColors.ink,
    fontSize: 15,
  },
  gradeOptions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  gradeOption: {
    minWidth: '47%',
    flexGrow: 1,
    height: 50,
    paddingHorizontal: 14,
    borderRadius: 13,
    borderWidth: 1,
    borderColor: teacherColors.border,
    backgroundColor: teacherColors.canvas,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
  },
  gradeOptionSelected: {
    backgroundColor: teacherColors.primarySoft,
    borderColor: teacherColors.primary,
    borderWidth: 2,
  },
  gradeDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
  },
  gradeOptionText: {
    color: teacherColors.inkSecondary,
    fontSize: 14,
    fontWeight: '700',
    flex: 1,
  },
  gradeOptionTextSelected: {
    color: teacherColors.primary,
    fontWeight: '800',
  },
  createButton: {
    height: 50,
    backgroundColor: teacherColors.primary,
    borderRadius: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    marginTop: 22,
  },
  pressed: {
    opacity: 0.84,
    transform: [{ scale: 0.99 }],
  },
});
