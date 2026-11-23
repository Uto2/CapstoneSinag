import TeacherStruggleAlerts from './TeacherStruggleAlerts';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Image,
  type ImageSourcePropType,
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
import { teacherTabRoute, type TeacherHost } from './teacherNavigation';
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
  host: TeacherHost;
  api: {
    get: (url: string, config?: any) => Promise<{ data: any }>;
    post: (url: string, data?: any, config?: any) => Promise<{ data: any }>;
  };
  readGet: (url: string, options?: any) => Promise<{ data: any }>;
  readsCache: {
    peek: <T = any>(url: string) => { data: T } | undefined;
  };
  teacher: TeacherIdentity;
  classRoutePrefix: string;
  brandLogoSource?: ImageSourcePropType;
};

export default function TeacherDashboardScreen({
  host,
  api,
  readGet,
  readsCache,
  teacher,
  classRoutePrefix,
  brandLogoSource,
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
        if (error.response?.status !== 401) {
          Alert.alert(
            'Could not load classes',
            error.response?.data?.detail ?? 'Check that the SINAG backend is running.',
          );
        }
      } finally {
        if (request === sequence.current) {
          setLoading(false);
          setRefreshing(false);
        }
      }
    },
    [api, readGet, readsCache],
  );

  useReadRefresh(
    useCallback(() => {
      void loadClasses();
      return () => {
        sequence.current += 1;
      };
    }, [loadClasses]),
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
        error.response?.data?.detail ?? 'Please check the class details.',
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
  const initials = `${firstName.charAt(0)}${lastName.charAt(0) || firstName.charAt(1) || ''}`.toUpperCase();

  const totalLearners = useMemo(
    () => classes.reduce((sum, c) => sum + Number(c.student_count ?? 0), 0),
    [classes],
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

  const displayedClasses = useMemo(() => {
    if (dashboardTab === 'today') {
      return classes.slice(0, 3);
    }
    return filteredClasses;
  }, [classes, dashboardTab, filteredClasses]);

  const listHeader = (
    <View>
      {/* Clean Studio Top Bar */}
      <View style={styles.topBar}>
        <View style={styles.brandGroup}>
          <View style={[styles.brandEmblem, brandLogoSource != null ? styles.brandEmblemLogo : null]}>
            {brandLogoSource ? (
              <Image
                source={brandLogoSource}
                style={styles.brandLogoImage}
                resizeMode="contain"
                accessibilityLabel="SINAG Logo"
              />
            ) : (
              <MaterialIcons name="wb-sunny" size={19} color={teacherColors.gold} />
            )}
          </View>
          <View>
            <View style={styles.brandTitleRow}>
              <Text style={styles.brand}>SINAG</Text>
              <View style={styles.studioPill}>
                <Text style={styles.studioPillText}>STUDIO</Text>
              </View>
            </View>
            <Text style={styles.brandSub} numberOfLines={1}>
              {teacher?.school_code ? `School ${teacher.school_code}` : 'Educator Workspace'}
            </Text>
          </View>
        </View>

        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Open educator profile"
          onPress={() => router.replace(teacherTabRoute(host, 'profile'))}
          style={({ pressed }) => [styles.profileChip, pressed && styles.pressed]}
        >
          <View style={styles.avatar}>
            <Text style={styles.avatarText}>{initials}</Text>
          </View>
          <MaterialIcons name="chevron-right" size={17} color={teacherColors.inkSecondary} />
        </Pressable>
      </View>

      {/* Learner Struggle & Priority Triage Bar */}
      <TeacherStruggleAlerts
        api={api}
        viewerId={teacher?.username ? `${teacher?.school_code || ''}:${teacher.username}` : ''}
        onReview={() => router.replace(teacherTabRoute(host, 'review'))}
      />

      {dashboardTab === 'today' && (
        <>
          {/* Clean Studio Greeting Hero Card */}
          <Entrance>
            <View style={[styles.heroCard, teacherCardShadow]}>
              <View style={styles.heroAccentStrip} />
              <View style={styles.heroBody}>
                <View style={styles.heroHeaderRow}>
                  <StudioBadge label="EDUCATOR STUDIO" tone="primary" icon="school" />
                  {pendingReviews > 0 ? (
                    <StudioBadge
                      label={`${pendingReviews} AI Pending`}
                      tone="ai"
                      icon="auto-awesome"
                    />
                  ) : (
                    <StudioBadge label="All Caught Up" tone="success" icon="check-circle" />
                  )}
                </View>

                <Text style={styles.welcome}>Kumusta, Teacher {firstName}!</Text>
                <Text style={styles.intro}>
                  {classes.length > 0
                    ? `Managing ${classes.length} active ${classes.length === 1 ? 'class' : 'classes'} and ${totalLearners} enrolled ${totalLearners === 1 ? 'learner' : 'learners'}.`
                    : 'Create your first class to preload DepEd MATATAG starter modules and invite learners.'}
                </Text>

                <View style={styles.heroActionRow}>
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => setShowCreate(true)}
                    style={({ pressed }) => [styles.primaryButton, pressed && styles.pressed]}
                  >
                    <MaterialIcons name="add-circle-outline" size={19} color="#FFFFFF" />
                    <Text style={styles.primaryButtonText}>Create Class</Text>
                  </Pressable>

                  {pendingReviews > 0 ? (
                    <Pressable
                      accessibilityRole="button"
                      onPress={() => router.replace(teacherTabRoute(host, 'review'))}
                      style={({ pressed }) => [styles.aiActionButton, pressed && styles.pressed]}
                    >
                      <MaterialIcons name="auto-awesome" size={17} color={teacherColors.ai} />
                      <Text style={styles.aiActionButtonText}>Review AI ({pendingReviews})</Text>
                    </Pressable>
                  ) : (
                    <Pressable
                      accessibilityRole="button"
                      onPress={() => setDashboardTab('classes')}
                      style={({ pressed }) => [styles.secondaryButton, pressed && styles.pressed]}
                    >
                      <MaterialIcons name="class" size={17} color={teacherColors.primary} />
                      <Text style={styles.secondaryButtonText}>All Classes</Text>
                    </Pressable>
                  )}
                </View>
              </View>
            </View>
          </Entrance>

          {/* 3-Column KPI Strip */}
          <View style={styles.kpiRow}>
            <StudioKpiCard
              label="Classes"
              value={classes.length}
              subtitle="Grades 7–10"
              icon="class"
              tone="primary"
              onPress={() => setDashboardTab('classes')}
            />
            <StudioKpiCard
              label="Learners"
              value={totalLearners}
              subtitle="Enrolled"
              icon="groups"
              tone="success"
              onPress={() => setDashboardTab('classes')}
            />
            <StudioKpiCard
              label="AI Queue"
              value={pendingReviews}
              subtitle={pendingReviews > 0 ? 'To approve' : 'Reviewed'}
              icon="auto-awesome"
              tone={pendingReviews > 0 ? 'ai' : 'neutral'}
              onPress={() => router.replace(teacherTabRoute(host, 'review'))}
            />
          </View>

          {/* 2x2 Quick Studio Grid (Matches Student Home Rhythm) */}
          <View style={styles.quickGridWrap}>
            <View style={styles.quickGrid}>
              <Pressable
                accessibilityRole="button"
                onPress={() => setShowCreate(true)}
                style={({ pressed }) => [styles.quickCard, teacherCardShadow, pressed && styles.pressed]}
              >
                <View style={[styles.quickIcon, { backgroundColor: teacherColors.primarySoft }]}>
                  <MaterialIcons name="add-business" size={20} color={teacherColors.primary} />
                </View>
                <View style={styles.quickTextBox}>
                  <Text numberOfLines={1} style={styles.quickTitle}>New Class</Text>
                  <Text numberOfLines={1} style={styles.quickSub}>Preload DepEd</Text>
                </View>
              </Pressable>

              <Pressable
                accessibilityRole="button"
                onPress={() => router.replace(teacherTabRoute(host, 'review'))}
                style={({ pressed }) => [styles.quickCard, teacherCardShadow, pressed && styles.pressed]}
              >
                <View style={[styles.quickIcon, { backgroundColor: teacherColors.aiSoft }]}>
                  <MaterialIcons name="auto-awesome" size={20} color={teacherColors.ai} />
                </View>
                <View style={styles.quickTextBox}>
                  <View style={styles.quickTitleRow}>
                    <Text numberOfLines={1} style={styles.quickTitle}>AI Review</Text>
                    {pendingReviews > 0 && (
                      <View style={styles.quickCountPill}>
                        <Text style={styles.quickCountText}>
                          {pendingReviews > 99 ? '99+' : pendingReviews}
                        </Text>
                      </View>
                    )}
                  </View>
                  <Text numberOfLines={1} style={styles.quickSub}>Drafts & Co-Pilot</Text>
                </View>
              </Pressable>

              <Pressable
                accessibilityRole="button"
                onPress={() => setDashboardTab('classes')}
                style={({ pressed }) => [styles.quickCard, teacherCardShadow, pressed && styles.pressed]}
              >
                <View style={[styles.quickIcon, { backgroundColor: teacherColors.goldSoft }]}>
                  <MaterialIcons name="layers" size={20} color={teacherColors.accentGoldText} />
                </View>
                <View style={styles.quickTextBox}>
                  <Text numberOfLines={1} style={styles.quickTitle}>Directory</Text>
                  <Text numberOfLines={1} style={styles.quickSub}>Search & Filter</Text>
                </View>
              </Pressable>

              <Pressable
                accessibilityRole="button"
                onPress={() => router.replace(teacherTabRoute(host, 'profile'))}
                style={({ pressed }) => [styles.quickCard, teacherCardShadow, pressed && styles.pressed]}
              >
                <View style={[styles.quickIcon, { backgroundColor: teacherColors.infoSoft }]}>
                  <MaterialIcons name="manage-accounts" size={20} color={teacherColors.info} />
                </View>
                <View style={styles.quickTextBox}>
                  <Text numberOfLines={1} style={styles.quickTitle}>Account</Text>
                  <Text numberOfLines={1} style={styles.quickSub}>Profile & Security</Text>
                </View>
              </Pressable>
            </View>
          </View>
        </>
      )}

      {/* Section Header */}
      <View style={styles.sectionHeader}>
        <View style={{ flex: 1 }}>
          <Text style={styles.sectionTitle}>
            {dashboardTab === 'classes' ? `Your Classes (${classes.length})` : 'Active Classes'}
          </Text>
          <Text style={styles.sectionSub}>
            {dashboardTab === 'classes'
              ? 'Open any class to manage students, content, homework & BKT insights'
              : 'Jump right back into your active classrooms'}
          </Text>
        </View>
        {dashboardTab === 'today' && classes.length > 3 ? (
          <Pressable
            accessibilityRole="button"
            onPress={() => setDashboardTab('classes')}
            style={({ pressed }) => [styles.seeAllBtn, pressed && styles.pressed]}
          >
            <Text style={styles.seeAllText}>See all ({classes.length})</Text>
            <MaterialIcons name="chevron-right" size={16} color={teacherColors.primary} />
          </Pressable>
        ) : dashboardTab === 'classes' ? (
          <Pressable
            accessibilityRole="button"
            onPress={() => setShowCreate(true)}
            style={({ pressed }) => [styles.compactPrimaryBtn, pressed && styles.pressed]}
          >
            <MaterialIcons name="add" size={17} color="#FFFFFF" />
            <Text style={styles.compactPrimaryBtnText}>New Class</Text>
          </Pressable>
        ) : null}
      </View>

      {/* Dedicated Directory Filter & Search (Classes Tab Only) */}
      {dashboardTab === 'classes' && classes.length > 0 && (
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
                  accessibilityRole="button"
                  accessibilityState={{ selected: active }}
                  onPress={() => setGradeFilter(lvl)}
                  style={[styles.filterChip, active && styles.filterChipActive]}
                >
                  <Text style={[styles.filterChipText, active && styles.filterChipTextActive]}>
                    {lvl === 'all' ? `All (${count})` : `Grade ${lvl} (${count})`}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>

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
        </View>
      )}
    </View>
  );

  const listFooter =
    dashboardTab === 'today' && classes.length > 3 ? (
      <Pressable
        accessibilityRole="button"
        onPress={() => setDashboardTab('classes')}
        style={({ pressed }) => [styles.viewAllFooterCard, pressed && styles.pressed]}
      >
        <Text style={styles.viewAllFooterText}>
          View all {classes.length} classes in Directory
        </Text>
        <MaterialIcons name="arrow-forward" size={17} color={teacherColors.primary} />
      </Pressable>
    ) : (
      <Pressable
        accessibilityRole="button"
        onPress={() => setShowCreate(true)}
        style={({ pressed }) => [styles.addCard, pressed && styles.pressed]}
      >
        <View style={styles.addIcon}>
          <MaterialIcons name="add" size={24} color={teacherColors.primary} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.addCardTitle}>Add Another Class</Text>
          <Text style={styles.addCardText}>
            Automatically preloads official DepEd MATATAG starter modules & quizzes
          </Text>
        </View>
        <MaterialIcons name="chevron-right" size={20} color={teacherColors.primary} />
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
          data={displayedClasses}
          keyExtractor={(item) => item.id}
          ListHeaderComponent={listHeader}
          ListFooterComponent={listFooter}
          ListEmptyComponent={
            <View style={[styles.empty, teacherCardShadow]}>
              <View style={styles.emptyIconCircle}>
                <MaterialIcons name="school" size={30} color={teacherColors.primary} />
              </View>
              <Text style={styles.emptyTitle}>
                {classes.length === 0 ? 'No active classes yet' : 'No matching classes'}
              </Text>
              <Text style={styles.emptyText}>
                {classes.length === 0
                  ? 'Create your first class to preload DepEd MATATAG modules and invite students.'
                  : 'Try clearing your grade filter or search query.'}
              </Text>
            </View>
          }
          contentContainerStyle={styles.list}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              tintColor={teacherColors.primary}
              colors={[teacherColors.primary, teacherColors.gold]}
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
                accessibilityRole="button"
                accessibilityLabel={`Open ${item.name}`}
                onPress={() => router.push(`${classRoutePrefix}/${item.id}` as any)}
                style={({ pressed }) => [styles.classCard, teacherCardShadow, pressed && styles.pressed]}
              >
                {/* Grade Accent Top Bar */}
                <View style={[styles.cardAccentBar, { backgroundColor: gPalette.accent }]} />

                <View style={styles.cardInner}>
                  {/* Top Row: Grade Badge + Invite Code Pill + Learner Count */}
                  <View style={styles.cardTopRow}>
                    <View style={styles.cardBadgeGroup}>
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
                          accessibilityRole="button"
                          accessibilityLabel={`Share invite code ${item.invite_code}`}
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
                            {isCopied ? 'COPIED' : item.invite_code}
                          </Text>
                        </Pressable>
                      ) : null}
                    </View>

                    <View style={styles.studentCountChip}>
                      <MaterialIcons name="people-outline" size={15} color={teacherColors.inkSecondary} />
                      <Text style={styles.studentCountText}>{item.student_count ?? 0}</Text>
                    </View>
                  </View>

                  {/* Class Title & Term Status Strip */}
                  <Text style={styles.className} numberOfLines={2}>{item.name}</Text>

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
                          <View
                            style={[
                              styles.termDot,
                              { backgroundColor: locked ? teacherColors.warning : teacherColors.success },
                            ]}
                          />
                          <Text
                            style={[
                              styles.termMiniText,
                              { color: locked ? teacherColors.warning : teacherColors.success },
                            ]}
                          >
                            T{termNum} {locked ? 'Locked' : 'Open'}
                          </Text>
                        </View>
                      );
                    })}
                  </View>

                  {/* Quest Progress Inset */}
                  <View style={styles.questProgressBox}>
                    <View style={styles.progressLabels}>
                      <View style={styles.questTitleGroup}>
                        <MaterialIcons
                          name={hasQuest ? 'assignment-turned-in' : 'menu-book'}
                          size={15}
                          color={teacherColors.primary}
                        />
                        <Text style={styles.questText} numberOfLines={1}>
                          {item.current_quest || 'No active homework quest'}
                        </Text>
                      </View>
                      <Text style={styles.progressPercentText}>
                        {hasQuest ? `${Math.round(progress)}%` : '—'}
                      </Text>
                    </View>
                    <StudioProgressBar
                      value={hasQuest ? progress : 0}
                      tone={progress >= 80 ? 'success' : 'primary'}
                      height={6}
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
                        <Text style={styles.noStudentsHint}>Share code to enroll learners</Text>
                      )}
                    </View>

                    <View style={styles.viewButton}>
                      <Text style={styles.viewButtonText}>Open</Text>
                      <MaterialIcons name="arrow-forward" size={14} color={teacherColors.primary} />
                    </View>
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
            <View style={[styles.modalCard, teacherCardShadow]}>
              <View style={styles.modalHeader}>
                <View style={{ flex: 1 }}>
                  <StudioBadge label="NEW CLASSROOM" tone="primary" icon="add-business" />
                  <Text style={styles.modalTitle}>Create a class</Text>
                  <Text style={styles.modalText}>
                    A unique invite code and official DepEd MATATAG starter modules will be prepared automatically.
                  </Text>
                </View>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Close create class modal"
                  onPress={() => setShowCreate(false)}
                  style={styles.modalCloseBtn}
                >
                  <MaterialIcons name="close" size={20} color={teacherColors.inkSecondary} />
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
                accessibilityRole="button"
                disabled={saving}
                onPress={createClass}
                style={({ pressed }) => [
                  styles.createButton,
                  saving && { opacity: 0.6 },
                  pressed && styles.pressed,
                ]}
              >
                {saving ? (
                  <ActivityIndicator color="#FFFFFF" />
                ) : (
                  <>
                    <MaterialIcons name="check" size={19} color="#FFFFFF" />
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
        host={host}
        onDashboardTab={setDashboardTab}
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
    paddingBottom: 28,
  },
  loadingWrap: {
    flex: 1,
  },
  loader: {
    marginTop: 48,
  },
  topBar: {
    minHeight: 64,
    paddingHorizontal: 18,
    paddingVertical: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#FFFDF8',
    borderBottomWidth: 1,
    borderBottomColor: teacherColors.border,
  },
  brandGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
    flex: 1,
  },
  brandEmblem: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: teacherColors.goldSoft,
    borderWidth: 1,
    borderColor: teacherColors.goldBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  brandEmblemLogo: {
    backgroundColor: 'transparent',
    borderWidth: 0,
    overflow: 'hidden',
  },
  brandLogoImage: {
    width: 38,
    height: 38,
    borderRadius: 10,
  },
  brandTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  brand: {
    color: teacherColors.ink,
    fontSize: 18,
    fontWeight: '900',
    letterSpacing: 0.5,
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
    fontSize: 11.5,
    fontWeight: '600',
    marginTop: 1,
  },
  profileChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingLeft: 4,
    paddingRight: 8,
    paddingVertical: 4,
    borderRadius: 999,
    backgroundColor: teacherColors.surface,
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
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '800',
  },
  heroCard: {
    marginHorizontal: 18,
    marginTop: 14,
    borderRadius: 20,
    backgroundColor: teacherColors.surface,
    borderWidth: 1,
    borderColor: teacherColors.border,
    overflow: 'hidden',
  },
  heroAccentStrip: {
    height: 4,
    backgroundColor: teacherColors.primary,
  },
  heroBody: {
    padding: 18,
  },
  heroHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 8,
  },
  welcome: {
    color: teacherColors.ink,
    fontSize: 22,
    lineHeight: 28,
    fontWeight: '900',
    marginTop: 10,
  },
  intro: {
    color: teacherColors.inkSecondary,
    fontSize: 13.5,
    lineHeight: 20,
    marginTop: 4,
  },
  heroActionRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 10,
    marginTop: 16,
    paddingTop: 14,
    borderTopWidth: 1,
    borderTopColor: teacherColors.borderSubtle,
  },
  primaryButton: {
    minHeight: 44,
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 12,
    backgroundColor: teacherColors.primary,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
  },
  primaryButtonText: {
    color: '#FFFFFF',
    fontSize: 13.5,
    fontWeight: '800',
    letterSpacing: 0.2,
  },
  secondaryButton: {
    minHeight: 44,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 12,
    backgroundColor: teacherColors.primarySoft,
    borderWidth: 1,
    borderColor: teacherColors.primaryBorder,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
  },
  secondaryButtonText: {
    color: teacherColors.primary,
    fontSize: 13,
    fontWeight: '800',
  },
  aiActionButton: {
    minHeight: 44,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 12,
    backgroundColor: teacherColors.aiSoft,
    borderWidth: 1,
    borderColor: teacherColors.aiBorder,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
  },
  aiActionButtonText: {
    color: teacherColors.ai,
    fontSize: 13,
    fontWeight: '800',
  },
  kpiRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    paddingHorizontal: 18,
    marginTop: 12,
  },
  quickGridWrap: {
    paddingHorizontal: 18,
    marginTop: 12,
  },
  quickGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  quickCard: {
    width: '48.4%',
    flexGrow: 1,
    backgroundColor: teacherColors.surface,
    borderRadius: 16,
    padding: 12,
    borderWidth: 1,
    borderColor: teacherColors.border,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  quickIcon: {
    width: 38,
    height: 38,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  quickTextBox: {
    flex: 1,
    minWidth: 0,
  },
  quickTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  quickTitle: {
    color: teacherColors.ink,
    fontSize: 13.5,
    fontWeight: '800',
    flexShrink: 1,
  },
  quickSub: {
    color: teacherColors.inkMuted,
    fontSize: 11.5,
    fontWeight: '600',
    marginTop: 1,
  },
  quickCountPill: {
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    paddingHorizontal: 5,
    backgroundColor: teacherColors.action,
    alignItems: 'center',
    justifyContent: 'center',
  },
  quickCountText: {
    color: '#FFFFFF',
    fontSize: 10,
    fontWeight: '900',
    fontVariant: ['tabular-nums'],
  },
  sectionHeader: {
    paddingHorizontal: 18,
    marginTop: 20,
    marginBottom: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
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
    lineHeight: 17,
  },
  seeAllBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 10,
    backgroundColor: teacherColors.primarySoft,
    borderWidth: 1,
    borderColor: teacherColors.primaryBorder,
  },
  seeAllText: {
    color: teacherColors.primary,
    fontSize: 12,
    fontWeight: '800',
  },
  compactPrimaryBtn: {
    minHeight: 38,
    paddingHorizontal: 13,
    paddingVertical: 8,
    borderRadius: 11,
    backgroundColor: teacherColors.primary,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  compactPrimaryBtnText: {
    color: '#FFFFFF',
    fontSize: 12.5,
    fontWeight: '800',
  },
  filterSection: {
    marginBottom: 14,
    gap: 10,
  },
  gradeFilterRow: {
    paddingHorizontal: 18,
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
    color: '#FFFFFF',
  },
  searchBar: {
    marginHorizontal: 18,
    height: 46,
    borderRadius: 14,
    backgroundColor: teacherColors.surface,
    borderWidth: 1,
    borderColor: teacherColors.border,
    paddingHorizontal: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  searchInput: {
    flex: 1,
    fontSize: 13.5,
    color: teacherColors.ink,
    paddingVertical: 8,
  },
  classCard: {
    marginHorizontal: 18,
    marginBottom: 12,
    borderRadius: 18,
    backgroundColor: teacherColors.surface,
    borderWidth: 1,
    borderColor: teacherColors.border,
    overflow: 'hidden',
  },
  cardAccentBar: {
    height: 3.5,
    width: '100%',
  },
  cardInner: {
    padding: 16,
  },
  cardTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  cardBadgeGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flexWrap: 'wrap',
    flex: 1,
  },
  gradePill: {
    borderRadius: 8,
    borderWidth: 1,
    paddingHorizontal: 9,
    paddingVertical: 3.5,
  },
  gradePillText: {
    fontSize: 11,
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
    fontSize: 11.5,
    fontWeight: '800',
    letterSpacing: 0.4,
    fontVariant: ['tabular-nums'],
  },
  studentCountChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 3.5,
    borderRadius: 8,
    backgroundColor: teacherColors.surfaceWarm,
    borderWidth: 1,
    borderColor: teacherColors.borderSubtle,
  },
  studentCountText: {
    color: teacherColors.inkSecondary,
    fontSize: 12,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
  },
  className: {
    color: teacherColors.ink,
    fontSize: 19,
    lineHeight: 24,
    fontWeight: '800',
    marginTop: 10,
  },
  termStatusStrip: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: 9,
  },
  termMiniPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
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
  termDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  termMiniText: {
    fontSize: 11,
    fontWeight: '700',
  },
  questProgressBox: {
    marginTop: 12,
    padding: 11,
    borderRadius: 12,
    backgroundColor: teacherColors.surfaceWarm,
    borderWidth: 1,
    borderColor: teacherColors.borderSubtle,
    gap: 7,
  },
  progressLabels: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  questTitleGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flex: 1,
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
    fontVariant: ['tabular-nums'],
  },
  cardFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 12,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: teacherColors.borderSubtle,
  },
  learnerStack: {
    minHeight: 28,
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
  },
  miniAvatar: {
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: teacherColors.primarySoft,
    borderWidth: 2,
    borderColor: teacherColors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  moreStudents: {
    minWidth: 30,
    height: 26,
    paddingHorizontal: 6,
    borderRadius: 13,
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
    fontSize: 11.5,
  },
  viewButton: {
    height: 34,
    borderRadius: 10,
    backgroundColor: teacherColors.primarySoft,
    borderWidth: 1,
    borderColor: teacherColors.primaryBorder,
    paddingHorizontal: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  viewButtonText: {
    color: teacherColors.primary,
    fontSize: 12,
    fontWeight: '800',
  },
  empty: {
    marginHorizontal: 18,
    marginBottom: 14,
    padding: 26,
    alignItems: 'center',
    backgroundColor: teacherColors.surface,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: teacherColors.border,
  },
  emptyIconCircle: {
    width: 54,
    height: 54,
    borderRadius: 27,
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
  viewAllFooterCard: {
    marginHorizontal: 18,
    marginTop: 4,
    paddingVertical: 14,
    paddingHorizontal: 16,
    borderRadius: 14,
    backgroundColor: teacherColors.primarySoft,
    borderWidth: 1,
    borderColor: teacherColors.primaryBorder,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  viewAllFooterText: {
    color: teacherColors.primary,
    fontSize: 13.5,
    fontWeight: '800',
  },
  addCard: {
    marginHorizontal: 18,
    marginTop: 4,
    padding: 16,
    borderRadius: 18,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: teacherColors.borderStrong,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: teacherColors.surfaceWarm,
  },
  addIcon: {
    width: 44,
    height: 44,
    borderRadius: 13,
    backgroundColor: teacherColors.primarySoft,
    borderWidth: 1,
    borderColor: teacherColors.primaryBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  addCardTitle: {
    color: teacherColors.ink,
    fontSize: 14.5,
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
    backgroundColor: 'rgba(61, 34, 48, 0.52)',
  },
  modalCenter: {
    flexGrow: 1,
    justifyContent: 'center',
    padding: 18,
  },
  modalCard: {
    width: '100%',
    maxWidth: 440,
    alignSelf: 'center',
    backgroundColor: teacherColors.surface,
    borderRadius: 22,
    padding: 20,
    borderWidth: 1,
    borderColor: teacherColors.border,
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 14,
    gap: 12,
  },
  modalCloseBtn: {
    width: 36,
    height: 36,
    borderRadius: 11,
    backgroundColor: teacherColors.surfaceSubtle,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalTitle: {
    color: teacherColors.ink,
    fontSize: 20,
    fontWeight: '900',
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
    height: 48,
    paddingHorizontal: 13,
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
    borderWidth: 1.5,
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
    height: 48,
    backgroundColor: teacherColors.primary,
    borderRadius: 13,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    marginTop: 20,
  },
  pressed: {
    opacity: 0.86,
    transform: [{ scale: 0.99 }],
  },
});
