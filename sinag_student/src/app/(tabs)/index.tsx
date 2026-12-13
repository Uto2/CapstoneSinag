import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Image,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Feather, MaterialIcons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useAuth } from '../../context/AuthContext';
import { readGet } from '../../lib/api';
import { studentReads } from '../../lib/serverReads';
import { useReadRefresh } from '../../../../sinag_shared/useReadRefresh';
import { homeLearning, type HomeModule } from '../../lib/homeLearning';
import AvatarWithBorder, { frameKeys } from '../../components/AvatarWithBorder';
import AchievementBadge from '../../components/AchievementBadge';
import {
  Card,
  ChunkyButton,
  Screen,
  StatTile,
  colors,
  radius,
  shadows,
  space,
  typography,
} from '../../../../sinag_shared/ui';
import { masteryPresentation } from '../../lib/masteryPresentation';
import { RemediationPlan, canOpenAssignment, remediationRoute } from '../../lib/remediation';

type Achievement = {
  id: string;
  achievement: { badge_name: string; description: string };
  awarded_at: string;
};

type SkillSummary = {
  id: string;
  name: string;
  is_mastered: boolean;
  is_locked: boolean;
  mastery_p: number | null;
  mastery_status?: string;
};

type ModuleLibrary = {
  class_name: string;
  grade_level: number;
  modules: HomeModule[];
  skills?: SkillSummary[];
};

type ProfileData = {
  login_streak: number;
  avatar_id?: number;
  level?: number;
  current_xp?: number;
  first_name?: string;
  last_name?: string;
};

type InventoryEntry = {
  id: string;
  is_equipped: boolean;
  item: { asset_key: string; name: string };
};

type Homework = {
  id: string;
  name: string;
  skill_name: string;
  due_date: string | null;
  assignment_id?: string | null;
  completion_item_id: string | null;
  progress: { status: 'pending' | 'overdue' | 'completed' }[];
};

export default function HomeDashboardScreen() {
  const { user } = useAuth();
  const router = useRouter();

  const [profile, setProfile] = useState<ProfileData | null>(
    () => studentReads.peek<ProfileData>('/auth/profile/')?.data ?? null,
  );
  const [equippedFrame, setEquippedFrame] = useState<string | null>(() => {
    const cachedInv = studentReads.peek<InventoryEntry[] | { results: InventoryEntry[] }>('/inventory/')?.data;
    if (!cachedInv) return null;
    const items = Array.isArray(cachedInv) ? cachedInv : cachedInv.results || [];
    return items.find((entry) => entry.is_equipped && frameKeys.includes(entry.item.asset_key))?.item.asset_key || null;
  });
  const [achievements, setAchievements] = useState<Achievement[]>(() => {
    const cachedAch = studentReads.peek<Achievement[] | { results: Achievement[] }>('/my-achievements/')?.data;
    return cachedAch ? (Array.isArray(cachedAch) ? cachedAch : cachedAch.results || []) : [];
  });
  const [homework, setHomework] = useState<Homework[]>(
    () => studentReads.peek<{ modules: Homework[] }>('/classes/my-modules/?summary=1')?.data?.modules || [],
  );
  const [remediations, setRemediations] = useState<any[]>(() => {
    const cachedRem = studentReads.peek<any[]>('/remediations/')?.data;
    return Array.isArray(cachedRem)
      ? cachedRem.filter(
          (p: RemediationPlan) =>
            p.state !== 'awaiting_teacher' &&
            p.state !== 'followup_complete' &&
            Boolean(p.released_at || p.practice || p.followup),
        )
      : [];
  });
  const [library, setLibrary] = useState<ModuleLibrary | null>(
    () => studentReads.peek<ModuleLibrary>('/classes/my-lesson-modules/')?.data ?? null,
  );
  const [libraryStatus, setLibraryStatus] = useState<'loading' | 'ready' | 'error'>(() =>
    studentReads.peek('/classes/my-lesson-modules/') ? 'ready' : 'loading',
  );
  const [refreshing, setRefreshing] = useState(false);
  const reloadCount = useRef(0);

  const streakDays = Math.max(0, profile?.login_streak ?? 0);
  const playerLevel = profile?.level ?? 1;
  const playerXp = profile?.current_xp ?? 0;
  const displayName = profile?.first_name || user?.first_name || 'Explorer';
  const gradeLevel = library?.grade_level ?? 7;
  const className = library?.class_name ?? 'Mathematics';

  const loadData = useCallback(async (force = false, showRefresh = force) => {
    const request = ++reloadCount.current;
    const isCurrent = () => request === reloadCount.current;
    if (showRefresh) setRefreshing(true);
    if (user?.has_class === false) {
      setLibrary(null);
      setLibraryStatus('ready');
      setHomework([]);
      setRemediations([]);
    }
    const cachedProf = studentReads.peek<ProfileData>('/auth/profile/');
    if (cachedProf) setProfile(cachedProf.data);
    const cachedInv = studentReads.peek<InventoryEntry[] | { results: InventoryEntry[] }>('/inventory/');
    if (cachedInv) {
      const items = Array.isArray(cachedInv.data) ? cachedInv.data : cachedInv.data.results || [];
      const frame = items.find((entry) => entry.is_equipped && frameKeys.includes(entry.item.asset_key));
      setEquippedFrame(frame?.item.asset_key || null);
    }
    const cachedAch = studentReads.peek<Achievement[] | { results: Achievement[] }>('/my-achievements/');
    if (cachedAch) {
      setAchievements(Array.isArray(cachedAch.data) ? cachedAch.data : cachedAch.data.results || []);
    }
    const cached = studentReads.peek<ModuleLibrary>('/classes/my-lesson-modules/');
    if (cached && user?.has_class !== false) {
      setLibrary(cached.data);
      setLibraryStatus('ready');
    }

    try {
      // Stream fast identity/badge reads independently so they render immediately
      // without waiting on the heavier curriculum endpoint.
      const profPromise = readGet<ProfileData>('/auth/profile/', { force })
        .then((res) => { if (isCurrent()) setProfile(res.data); return res; })
        .catch(() => null);
      const invPromise = readGet<InventoryEntry[] | { results: InventoryEntry[] }>('/inventory/', { force })
        .then((res) => {
          if (isCurrent()) {
            const items = Array.isArray(res.data) ? res.data : res.data.results || [];
            const frame = items.find(
              (entry) => entry.is_equipped && frameKeys.includes(entry.item.asset_key),
            );
            setEquippedFrame(frame?.item.asset_key || null);
          }
          return res;
        })
        .catch(() => null);
      const achPromise = readGet<Achievement[] | { results: Achievement[] }>('/my-achievements/', { force })
        .then((res) => {
          if (isCurrent()) {
            setAchievements(Array.isArray(res.data) ? res.data : res.data.results || []);
          }
          return res;
        })
        .catch(() => null);
      const libPromise = user?.has_class === false
        ? Promise.resolve(null)
        : readGet<ModuleLibrary>('/classes/my-lesson-modules/', { force })
            .then((res) => {
              if (isCurrent()) {
                setLibrary(res.data);
                setLibraryStatus('ready');
              }
              return res;
            })
            .catch(() => null);
      const hwPromise = user?.has_class === false
        ? Promise.resolve(null)
        : readGet<{ modules: (Homework & { is_teacher_quiz?: boolean; is_module_quiz?: boolean })[] }>('/classes/my-modules/?summary=1', { force })
            .then((res) => {
              if (isCurrent()) {
                const items = (res.data?.modules || []).filter(
                  (m) => !m.is_teacher_quiz && !m.is_module_quiz && !(m.completion_item_id && !m.due_date),
                );
                setHomework(items);
              }
              return res;
            })
            .catch(() => null);
      const remPromise = user?.has_class === false
        ? Promise.resolve(null)
        : readGet<any[]>('/remediations/', { force })
            .then((res) => {
              if (isCurrent()) {
                const released = (Array.isArray(res.data) ? res.data : []).filter(
                  (p: RemediationPlan) =>
                    p.state !== 'awaiting_teacher' &&
                    p.state !== 'followup_complete' &&
                    Boolean(p.released_at || p.practice || p.followup),
                );
                setRemediations(released);
              }
              return res;
            })
            .catch(() => null);

      const [profRes, , , libRes] = await Promise.all([
        profPromise, invPromise, achPromise, libPromise, hwPromise, remPromise,
      ]);
      if (!isCurrent()) return false;
      const accountReady = Boolean(profRes);
      const learningReady = user?.has_class === false || Boolean(libRes || cached);
      if (!learningReady) setLibraryStatus('error');
      return accountReady && learningReady;
    } finally {
      if (showRefresh) setRefreshing(false);
    }
  }, [user?.user_id, user?.has_class]);

  // A restored login can become ready after the tab's first focus event. Tie
  // the initial read to the restored account as well, so Home never requires a
  // manual pull-to-refresh to replace its fallback profile.
  useEffect(() => {
    if (!user?.user_id) return;
    let active = true;
    let retry: ReturnType<typeof setTimeout> | undefined;
    void loadData(true, false).then((ready) => {
      if (!ready && active) {
        retry = setTimeout(() => {
          if (active) void loadData(true, false);
        }, 750);
      }
    });
    return () => {
      active = false;
      if (retry) clearTimeout(retry);
    };
  }, [user?.user_id, loadData]);

  useReadRefresh(
    useCallback(() => {
      void loadData(false, false);
    }, [loadData]),
  );

  // Skill strength summary counts
  const skillStrengthCounts = useMemo(() => {
    const counts = { mastered: 0, strong: 0, learning: 0, new: 0 };
    if (!library?.skills) return counts;
    for (const sk of library.skills) {
      const pres = masteryPresentation(sk.mastery_p, sk.mastery_status);
      counts[pres.strength] += 1;
    }
    return counts;
  }, [library?.skills]);

  // Pending homework
  const pendingHomework = useMemo(() => {
    return homework
      .filter((h) => !h.progress?.some((p) => p.status === 'completed'))
      .slice(0, 3);
  }, [homework]);

  // Next active module
  const learning = useMemo(() => {
    return homeLearning(library?.modules, libraryStatus);
  }, [library?.modules, libraryStatus]);

  const nextModule = learning.module;
  const modPct =
    nextModule && nextModule.total_items > 0
      ? Math.round((nextModule.completed_items / nextModule.total_items) * 100)
      : 0;

  return (
    <Screen
      hasBottomTabs
      refreshing={refreshing}
      onRefresh={() => loadData(true)}
    >
      {/* 1. Header Bar: Profile info on left, XP pill on right */}
      <View style={styles.headerRow}>
        <TouchableOpacity
          onPress={() => router.push('/(tabs)/profile')}
          accessibilityRole="button"
          accessibilityLabel="Open profile"
          style={styles.avatarWrap}
        >
          <AvatarWithBorder
            avatarId={profile?.avatar_id ?? 0}
            borderAssetKey={equippedFrame}
            name={displayName}
            size={50}
          />
        </TouchableOpacity>

        <View style={styles.headerGreetingBox}>
          <Text numberOfLines={1} style={styles.greetingTitle}>
            Kumusta, {displayName}!
          </Text>
          <Text numberOfLines={1} style={styles.greetingSub}>
            {user?.has_class === false ? 'Your learning journey starts here' : `Grade ${gradeLevel} · ${className}`}
          </Text>
        </View>

        {/* XP balance pill linking to Shop */}
        <TouchableOpacity
          onPress={() => router.push('/(tabs)/shop')}
          accessibilityRole="button"
          accessibilityLabel="View XP balance and Shop"
          style={styles.xpBalancePill}
        >
          <MaterialIcons name="stars" size={17} color={colors.gold} />
          <Text numberOfLines={1} style={styles.xpBalanceText}>
            {playerXp.toLocaleString()} XP
          </Text>
        </TouchableOpacity>
      </View>

      {/* 2. Compact 3-item Stats Strip */}
      {user?.has_class === false && <View style={{ marginBottom: 20, backgroundColor: '#FFF8E9', borderWidth: 1, borderColor: '#E8D5AE', borderRadius: 20, padding: 20 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 10 }}>
          <MaterialIcons name="school" size={24} color="#7A304A" />
          <Text style={{ color: '#57142B', fontSize: 18, fontWeight: '700' }}>Connect to your classroom</Text>
        </View>
        <Text style={{ color: '#72584E', fontSize: 14, lineHeight: 21, marginBottom: 16 }}>Enter your class code to access lessons.</Text>
        <TouchableOpacity accessibilityRole="button" onPress={() => router.push('/join-class')}
          style={{ minHeight: 44, borderRadius: 12, backgroundColor: '#7A304A', alignItems: 'center', justifyContent: 'center' }}>
          <Text style={{ color: '#FFFFFF', fontWeight: '700', fontSize: 14 }}>Join a class</Text>
        </TouchableOpacity>
      </View>}
      <View style={styles.statsStrip}>
        <StatTile
          compact
          materialIconName="local-fire-department"
          accentColor={colors.action}
          value={`${streakDays}d`}
          label="Streak"
        />
        <StatTile
          compact
          materialIconName="stars"
          accentColor={colors.gold}
          value={`Lv.${playerLevel}`}
          label="Rank"
        />
        <StatTile
          compact
          materialIconName="emoji-events"
          accentColor="#E2A437"
          value={achievements.length}
          label="Badges"
        />
      </View>

      {/* 2.2 Quick Explore & Practice Grid */}
      <View style={styles.sectionWrap}>
        <View style={styles.quickGrid}>
          <TouchableOpacity
            style={styles.quickCard}
            onPress={() => router.push('/(tabs)/library' as any)}
            accessibilityRole="button"
            accessibilityLabel="Open Study Library"
          >
            <View style={[styles.quickIcon, { backgroundColor: '#FFF0DC' }]}>
              <MaterialIcons name="menu-book" size={20} color="#D97706" />
            </View>
            <View style={styles.quickTextBox}>
              <Text numberOfLines={1} style={styles.quickTitle}>Library</Text>
              <Text numberOfLines={1} style={styles.quickSub}>Modules & Offline</Text>
            </View>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.quickCard}
            onPress={() => router.push('/(tabs)/skill-tree' as any)}
            accessibilityRole="button"
            accessibilityLabel="Open Skill Tree"
          >
            <View style={[styles.quickIcon, { backgroundColor: '#F3EBFA' }]}>
              <MaterialIcons name="account-tree" size={20} color="#7E22CE" />
            </View>
            <View style={styles.quickTextBox}>
              <Text numberOfLines={1} style={styles.quickTitle}>Skill Tree</Text>
              <Text numberOfLines={1} style={styles.quickSub}>RPG Mastery Map</Text>
            </View>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.quickCard}
            onPress={() => router.push('/(tabs)/leaderboard' as any)}
            accessibilityRole="button"
            accessibilityLabel="Open Class Leaderboard"
          >
            <View style={[styles.quickIcon, { backgroundColor: '#E5F6EE' }]}>
              <MaterialIcons name="leaderboard" size={20} color="#059669" />
            </View>
            <View style={styles.quickTextBox}>
              <Text numberOfLines={1} style={styles.quickTitle}>Ranks</Text>
              <Text numberOfLines={1} style={styles.quickSub}>Standings & Medals</Text>
            </View>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.quickCard}
            onPress={() => router.push('/(tabs)/shop' as any)}
            accessibilityRole="button"
            accessibilityLabel="Open Rewards Shop"
          >
            <View style={[styles.quickIcon, { backgroundColor: '#FFF4DD' }]}>
              <MaterialIcons name="storefront" size={20} color="#B45309" />
            </View>
            <View style={styles.quickTextBox}>
              <Text numberOfLines={1} style={styles.quickTitle}>Shop</Text>
              <Text numberOfLines={1} style={styles.quickSub}>Frames & Avatars</Text>
            </View>
          </TouchableOpacity>
        </View>
      </View>

      {/* 2.5 Teacher Remedial Alert Card */}
      {remediations.length > 0 && (() => {
        const activePlan: RemediationPlan = remediations[0];
        const useFollowup = activePlan.state === 'followup_ready' && canOpenAssignment(activePlan.followup);
        const activeAssignment = useFollowup ? activePlan.followup : (activePlan.practice ?? activePlan.followup);
        const purpose: 'practice' | 'followup' = useFollowup || !activePlan.practice ? 'followup' : 'practice';
        const activeAttemptId = purpose === 'followup' ? activePlan.followup_attempt_id : activePlan.practice_attempt_id;
        const activeAttemptState = purpose === 'followup' ? activePlan.followup_attempt_state : activePlan.practice_attempt_state;
        const isResuming = Boolean(activeAttemptId && activeAttemptState && activeAttemptState !== 'finalized');
        const canLaunchDirectly = canOpenAssignment(activeAssignment);
        const launchIntervention = () => {
          if (canLaunchDirectly && activeAssignment) {
            const targetRoute = remediationRoute(activePlan, purpose);
            router.push({
              pathname: targetRoute,
              params: {
                questId: activeAssignment.quest_id,
                assignmentId: activeAssignment.id,
                ...(targetRoute === '/quest/victory' && activeAttemptId ? { attemptId: activeAttemptId } : {}),
              },
            } as any);
          } else {
            router.push({ pathname: '/quest/topic', params: { skillId: activePlan.skill_id } } as any);
          }
        };

        return (
          <View style={styles.sectionWrap}>
            <View style={styles.sectionHeaderRow}>
              <Text style={styles.sectionHeading}>Teacher Intervention</Text>
              <TouchableOpacity
                onPress={() => router.push({ pathname: '/quest/topic', params: { skillId: activePlan.skill_id } } as any)}
              >
                <Text style={styles.seeAllLink}>Open Topic</Text>
              </TouchableOpacity>
            </View>
            <Card variant="elevated" style={[styles.heroCard, { borderColor: '#C084FC', backgroundColor: '#FAF5FF' }]}>
              <TouchableOpacity activeOpacity={0.85} onPress={launchIntervention}>
                <View style={styles.heroCardHeader}>
                  <View style={[styles.heroModuleBadge, { backgroundColor: '#F3E8FF' }]}>
                    <MaterialIcons name="auto-awesome" size={24} color="#7E22CE" />
                  </View>
                  <View style={styles.heroModuleTextBox}>
                    <Text numberOfLines={1} style={[styles.heroEyebrow, { color: '#7E22CE' }]}>
                      {!activePlan.practice
                        ? 'TEACHER-APPROVED REMEDIAL READY'
                        : useFollowup
                          ? 'REMEDIAL QUIZ READY'
                          : 'REMEDIAL QUIZ READY'}
                    </Text>
                    <Text numberOfLines={2} style={styles.heroModuleTitle}>
                      {activeAssignment?.name || activePlan.skill_name}
                    </Text>
                  </View>
                </View>
                <Text style={{ fontSize: 13, color: '#6B21A8', marginTop: 4, lineHeight: 18 }}>
                  {activePlan.explanation ||
                    (canLaunchDirectly
                      ? `Topic: ${activePlan.skill_name}. Tap below to ${isResuming ? 'continue' : 'start'} your teacher-approved activity.`
                      : activeAssignment?.detail || `Topic: ${activePlan.skill_name}. Open the topic to continue.`)}
                </Text>
              </TouchableOpacity>
              <ChunkyButton
                title={
                  canLaunchDirectly
                    ? purpose === 'followup'
                      ? (isResuming ? 'Resume Remedial Quiz' : 'Start Remedial Quiz')
                      : (isResuming ? 'Resume Remedial Quiz' : 'Start Remedial Quiz')
                    : 'Open Topic'
                }
                variant="primary"
                size="md"
                icon="arrow-right"
                iconPosition="right"
                onPress={launchIntervention}
                style={{ marginTop: space.sm, backgroundColor: '#7E22CE', borderColor: '#6B21A8' }}
              />
            </Card>
          </View>
        );
      })()}

      {/* 3. Hero Continue Learning Card */}
      <View style={styles.sectionWrap}>
        <Text style={styles.sectionHeading}>Continue Learning</Text>
        {nextModule ? (
          <Card variant="elevated" style={styles.heroCard}>
            <View style={styles.heroCardHeader}>
              <View style={styles.heroModuleBadge}>
                <Feather name="play-circle" size={24} color={colors.action} />
              </View>
              <View style={styles.heroModuleTextBox}>
                <Text numberOfLines={1} style={styles.heroEyebrow}>
                  {nextModule.skill_name || `MODULE`}
                </Text>
                <Text numberOfLines={2} style={styles.heroModuleTitle}>
                  {nextModule.title}
                </Text>
              </View>
            </View>

            {/* Progress bar */}
            <View style={styles.heroProgressBox}>
              <View style={styles.heroProgressBar}>
                <View style={[styles.heroProgressFill, { width: `${Math.max(5, modPct)}%` }]} />
              </View>
              <Text style={styles.heroProgressLabel}>
                {nextModule.completed_items} of {nextModule.total_items} items ({modPct}%)
              </Text>
            </View>

            {/* Action CTA Button */}
            <ChunkyButton
              title="Continue Lesson"
              variant="primary"
              size="lg"
              fullWidth
              icon="arrow-right"
              iconPosition="right"
              onPress={() =>
                router.push({
                  pathname: '/curriculum/module/[moduleId]',
                  params: { moduleId: nextModule.id },
                } as any)
              }
              style={styles.heroCtaButton}
            />
          </Card>
        ) : (
          <Card variant="elevated" style={styles.heroCard}>
            <View style={styles.heroCompleteContent}>
              <MaterialIcons name="verified" size={44} color={colors.success} />
              <Text style={styles.heroCompleteTitle}>Modules complete</Text>
              <Text style={styles.heroCompleteSubtitle}>
                Open your learning path to continue practicing.
              </Text>
              <ChunkyButton
                title="Learning path"
                variant="gold"
                size="md"
                icon="git-branch"
                onPress={() => router.push('/(tabs)/skill-tree' as any)}
                style={{ marginTop: space.sm }}
              />
            </View>
          </Card>
        )}
      </View>

      {/* 4. Pending Homework / To-Do Card */}
      {pendingHomework.length > 0 && (
        <View style={styles.sectionWrap}>
          <View style={styles.sectionHeaderRow}>
            <Text style={styles.sectionHeading}>Assignments</Text>
            <TouchableOpacity
              onPress={() => router.push({ pathname: '/(tabs)/library', params: { tab: 'homework' } } as any)}
            >
              <Text style={styles.seeAllLink}>View all ({homework.length})</Text>
            </TouchableOpacity>
          </View>

          <Card style={styles.todoCard}>
            {pendingHomework.map((hw, idx) => {
              const isOverdue = hw.progress?.some((p) => p.status === 'overdue');
              const dueDateFormatted = hw.due_date
                ? new Date(hw.due_date).toLocaleDateString(undefined, {
                    month: 'short',
                    day: 'numeric',
                  })
                : 'No due date';

              return (
                <View
                  key={hw.id}
                  style={[
                    styles.todoRow,
                    idx < pendingHomework.length - 1 && styles.todoRowBorder,
                  ]}
                >
                  <View style={styles.todoIconCircle}>
                    <Feather
                      name="clock"
                      size={18}
                      color={isOverdue ? colors.danger : colors.action}
                    />
                  </View>
                  <View style={styles.todoTextBox}>
                    <Text numberOfLines={1} style={styles.todoTitle}>
                      {hw.name}
                    </Text>
                    <Text numberOfLines={1} style={styles.todoSub}>
                      {hw.skill_name || 'Mathematics'} · {isOverdue ? 'Overdue' : `Due ${dueDateFormatted}`}
                    </Text>
                  </View>
                  <TouchableOpacity
                    accessibilityRole="button"
                    onPress={() => {
                      router.push({
                        pathname: '/quest/splash',
                        params: {
                          questId: hw.id,
                          ...(hw.assignment_id ? { assignmentId: hw.assignment_id } : {}),
                          ...(hw.completion_item_id ? { completionItemId: hw.completion_item_id } : {}),
                        },
                      } as any);
                    }}
                    style={styles.todoActionBtn}
                  >
                    <Text style={styles.todoActionText}>Start</Text>
                  </TouchableOpacity>
                </View>
              );
            })}
          </Card>
        </View>
      )}

      {/* 5. Skill Strength Overview Card */}
      {library?.skills && library.skills.length > 0 && (
        <View style={styles.sectionWrap}>
          <View style={styles.sectionHeaderRow}>
            <Text style={styles.sectionHeading}>Your Topic Skills</Text>
            <TouchableOpacity
              onPress={() => router.push('/(tabs)/skill-tree' as any)}
            >
              <Text style={styles.seeAllLink}>Open Path</Text>
            </TouchableOpacity>
          </View>

          <Card style={styles.skillOverviewCard}>
            <View style={styles.skillStrengthPillsRow}>
              <View style={[styles.strengthSummaryPill, { backgroundColor: colors.successSoft, borderColor: '#86EFAC' }]}>
                <Text style={[styles.strengthSummaryCount, { color: colors.strengthMastered }]}>
                  {skillStrengthCounts.mastered}
                </Text>
                <Text style={[styles.strengthSummaryLabel, { color: colors.strengthMastered }]}>
                  Mastered
                </Text>
              </View>

              <View style={[styles.strengthSummaryPill, { backgroundColor: '#EFF6FF', borderColor: '#93C5FD' }]}>
                <Text style={[styles.strengthSummaryCount, { color: colors.strengthStrong }]}>
                  {skillStrengthCounts.strong}
                </Text>
                <Text style={[styles.strengthSummaryLabel, { color: colors.strengthStrong }]}>
                  Strong
                </Text>
              </View>

              <View style={[styles.strengthSummaryPill, { backgroundColor: colors.warningSoft, borderColor: '#FDE68A' }]}>
                <Text style={[styles.strengthSummaryCount, { color: colors.strengthLearning }]}>
                  {skillStrengthCounts.learning}
                </Text>
                <Text style={[styles.strengthSummaryLabel, { color: colors.strengthLearning }]}>
                  Learning
                </Text>
              </View>

              <View style={[styles.strengthSummaryPill, { backgroundColor: '#F5F2EE', borderColor: '#D8C8B6' }]}>
                <Text style={[styles.strengthSummaryCount, { color: colors.strengthNew }]}>
                  {skillStrengthCounts.new}
                </Text>
                <Text style={[styles.strengthSummaryLabel, { color: colors.strengthNew }]}>
                  New
                </Text>
              </View>
            </View>

            <ChunkyButton
              title="View Interactive Skill Tree"
              variant="surface"
              size="sm"
              icon="git-branch"
              fullWidth
              onPress={() => router.push('/(tabs)/skill-tree' as any)}
              style={{ marginTop: space.sm }}
            />
          </Card>
        </View>
      )}

      {/* 6. Recent Badges Card */}
      <View style={styles.sectionWrap}>
        <Text style={styles.sectionHeading}>Recent Achievements</Text>
        <Card style={styles.badgesCard}>
          {achievements.length > 0 ? (
            achievements.slice(0, 3).map((item, idx) => (
              <View
                key={item.id}
                style={[
                  styles.badgeRow,
                  idx < Math.min(achievements.length, 3) - 1 && styles.badgeRowBorder,
                ]}
              >
                <View style={[styles.badgeCircle, { backgroundColor: 'transparent', borderWidth: 0 }]}>
                  <AchievementBadge name={item.achievement.badge_name} size={36} />
                </View>
                <View style={styles.badgeTextBox}>
                  <Text numberOfLines={1} style={styles.badgeName}>
                    {item.achievement.badge_name}
                  </Text>
                  <Text numberOfLines={2} style={styles.badgeDesc}>
                    {item.achievement.description}
                  </Text>
                </View>
              </View>
            ))
          ) : (
            <View style={styles.emptyBadgesBox}>
              <MaterialIcons name="emoji-events" size={32} color={colors.lineStrong} />
              <Text style={styles.emptyBadgesText}>
                Complete quests and modules to earn your first badge!
              </Text>
            </View>
          )}
        </Card>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.xs + 2,
    paddingVertical: space.xs,
  },
  avatarWrap: {
    width: 52,
    height: 52,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  headerGreetingBox: {
    flex: 1,
    minWidth: 0,
    justifyContent: 'center',
  },
  greetingTitle: {
    ...typography.heading,
    fontSize: 19,
    color: colors.ink,
  },
  greetingSub: {
    ...typography.caption,
    fontSize: 12,
    color: colors.inkSecondary,
    marginTop: 1,
  },
  xpBalancePill: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surface,
    paddingVertical: 6,
    paddingHorizontal: space.sm,
    borderRadius: radius.full,
    borderWidth: 1.5,
    borderColor: colors.line,
    borderBottomWidth: 3,
    borderBottomColor: colors.lineStrong,
    gap: 5,
    flexShrink: 0,
  },
  xpBalanceText: {
    ...typography.label,
    fontSize: 12,
    color: colors.inkWarm,
    ...typography.tabular,
  },
  statsStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.xs,
    marginVertical: space.xs + 2,
  },
  sectionWrap: {
    marginTop: space.md,
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: space.xs,
  },
  sectionHeading: {
    ...typography.heading,
    fontSize: 17,
    color: colors.ink,
    marginBottom: space.xs,
  },
  seeAllLink: {
    ...typography.label,
    fontSize: 13,
    color: colors.brand,
  },
  heroCard: {
    padding: space.md,
    backgroundColor: colors.surface,
  },
  heroCardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
  },
  heroModuleBadge: {
    width: 44,
    height: 44,
    borderRadius: radius.md,
    backgroundColor: colors.actionSoft,
    borderWidth: 1.5,
    borderColor: '#FFAE60',
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  heroModuleTextBox: {
    flex: 1,
    minWidth: 0,
  },
  heroEyebrow: {
    ...typography.caption,
    fontSize: 11,
    fontWeight: '800',
    color: colors.action,
    textTransform: 'uppercase',
  },
  heroModuleTitle: {
    ...typography.title,
    fontSize: 17,
    lineHeight: 22,
    color: colors.ink,
    marginTop: 2,
  },
  heroProgressBox: {
    marginTop: space.md,
    gap: 6,
  },
  heroProgressBar: {
    height: 8,
    borderRadius: 4,
    backgroundColor: '#EFE7D8',
    overflow: 'hidden',
  },
  heroProgressFill: {
    height: '100%',
    backgroundColor: colors.action,
    borderRadius: 4,
  },
  heroProgressLabel: {
    ...typography.caption,
    fontSize: 12,
    color: colors.muted,
    ...typography.tabular,
  },
  heroCtaButton: {
    marginTop: space.md,
  },
  heroCompleteContent: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: space.md,
    gap: space.xs,
  },
  heroCompleteTitle: {
    ...typography.heading,
    fontSize: 18,
    color: colors.ink,
  },
  heroCompleteSubtitle: {
    ...typography.bodySm,
    color: colors.muted,
    textAlign: 'center',
    paddingHorizontal: space.sm,
  },
  todoCard: {
    padding: space.xs,
  },
  todoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: space.xs + 2,
    paddingHorizontal: space.xs,
    gap: space.xs + 2,
  },
  todoRowBorder: {
    borderBottomWidth: 1,
    borderBottomColor: colors.lineLight,
  },
  todoIconCircle: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: colors.surfaceSubtle,
    borderWidth: 1,
    borderColor: colors.line,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  todoTextBox: {
    flex: 1,
    minWidth: 0,
  },
  todoTitle: {
    ...typography.label,
    fontSize: 14,
    color: colors.ink,
  },
  todoSub: {
    ...typography.caption,
    color: colors.muted,
    marginTop: 1,
  },
  todoActionBtn: {
    paddingVertical: 5,
    paddingHorizontal: space.sm,
    borderRadius: radius.sm,
    backgroundColor: colors.actionSoft,
    borderWidth: 1,
    borderColor: '#FFAE60',
    flexShrink: 0,
  },
  todoActionText: {
    ...typography.label,
    fontSize: 12,
    color: colors.action,
  },
  skillOverviewCard: {
    padding: space.md,
  },
  skillStrengthPillsRow: {
    flexDirection: 'row',
    gap: 6,
    justifyContent: 'space-between',
  },
  strengthSummaryPill: {
    flex: 1,
    minWidth: 0,
    paddingVertical: 8,
    paddingHorizontal: 4,
    borderRadius: radius.md,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  strengthSummaryCount: {
    ...typography.title,
    fontSize: 18,
    lineHeight: 22,
    ...typography.tabular,
  },
  strengthSummaryLabel: {
    ...typography.caption,
    fontSize: 11,
    fontWeight: '800',
    marginTop: 2,
  },
  badgesCard: {
    padding: space.xs,
  },
  badgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: space.xs + 2,
    paddingHorizontal: space.xs,
    gap: space.sm,
  },
  badgeRowBorder: {
    borderBottomWidth: 1,
    borderBottomColor: colors.lineLight,
  },
  badgeCircle: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: colors.goldSoft,
    borderWidth: 1,
    borderColor: colors.goldLight,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  badgeTextBox: {
    flex: 1,
    minWidth: 0,
  },
  badgeName: {
    ...typography.label,
    fontSize: 14,
    color: colors.ink,
  },
  badgeDesc: {
    ...typography.caption,
    color: colors.inkSecondary,
    marginTop: 2,
  },
  emptyBadgesBox: {
    paddingVertical: space.md,
    alignItems: 'center',
    justifyContent: 'center',
    gap: space.xs,
  },
  emptyBadgesText: {
    ...typography.caption,
    color: colors.muted,
    textAlign: 'center',
    paddingHorizontal: space.md,
  },
  quickGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    rowGap: 10,
  },
  quickCard: {
    width: '48.5%',
    flexDirection: 'row',
    alignItems: 'center',
    padding: 10,
    borderRadius: radius.lg,
    backgroundColor: colors.surface,
    borderWidth: 1.5,
    borderColor: colors.line,
    borderBottomWidth: 3,
    borderBottomColor: colors.lineStrong,
    gap: 8,
  },
  quickIcon: {
    width: 38,
    height: 38,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  quickTextBox: {
    flex: 1,
    minWidth: 0,
  },
  quickTitle: {
    ...typography.label,
    fontSize: 13,
    color: colors.ink,
  },
  quickSub: {
    ...typography.caption,
    fontSize: 10.5,
    color: colors.inkSecondary,
    marginTop: 1,
  },
});
