import React, { useCallback, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { Feather, MaterialIcons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import {
  AppHeader,
  Card,
  ChunkyButton,
  FilterChips,
  ListRow,
  Screen,
  SegmentedControl,
  SkillStrengthBadge,
  StatusBanner,
  colors,
  radius,
  shadows,
  space,
  typography,
} from '../../../../sinag_shared/ui';
import { readGet } from '../../lib/api';
import { studentReads } from '../../lib/serverReads';
import { useJourneyReady } from '../../../../sinag_shared/journeyMetrics';
import { useReadRefresh } from '../../../../sinag_shared/useReadRefresh';
import { Availability, availabilityMessage } from '../../lib/availability';
import { masteryPresentation } from '../../lib/masteryPresentation';
import TermStrip, { TermRelease } from '../../components/TermStrip';

// ── Types ─────────────────────────────────────────────────────────────────────
type ItemType = 'note' | 'ai_lesson' | 'activity' | 'resource' | 'poll';

type LessonItem = {
  id: string;
  title: string;
  type: ItemType;
  order: number;
  resource_url: string;
  quest_id: string | null;
  is_completed: boolean;
};

type LessonModule = {
  id: string;
  title: string;
  description: string;
  order: number;
  skill_id?: string;
  skill_name: string;
  term_number?: number;
  unlock_at: string | null;
  prerequisite_id: string | null;
  is_locked: boolean;
  lock_reason: string | null;
  availability?: Availability;
  total_items: number;
  completed_items: number;
  is_complete: boolean;
  items?: LessonItem[];
};

type SkillNodeData = {
  id: string;
  name: string;
  domain?: string;
  deped_code?: string;
  term_number?: number;
  grade_level?: number;
  parent_skill_id?: string | null;
  required_skill_ids?: string[];
  mastery_p: number | null;
  mastery_status?: string;
  is_mastered: boolean;
  is_locked: boolean;
  lock_reason?: string | null;
  availability?: Availability;
};

type ModuleLibrary = {
  terms?: TermRelease[];
  class_id?: string;
  class_name: string;
  grade_level: number;
  modules: LessonModule[];
  skills?: SkillNodeData[];
};

type Homework = {
  id: string;
  name: string;
  skill_name: string;
  due_date: string | null;
  completion_item_id: string | null;
  assignment_id?: string;
  availability?: Availability;
  progress: { status: 'pending' | 'overdue' | 'completed' }[];
};

const ITEM_ICONS: Record<ItemType, { name: keyof typeof Feather.glyphMap; label: string; color: string; bg: string }> = {
  note: { name: 'book-open', label: 'Note', color: colors.brand, bg: colors.brandSoft },
  ai_lesson: { name: 'cpu', label: 'AI Lesson', color: '#9333EA', bg: '#F3E8FF' },
  activity: { name: 'play-circle', label: 'Quest', color: colors.action, bg: colors.actionSoft },
  resource: { name: 'link', label: 'Resource', color: '#0284C7', bg: '#E0F2FE' },
  poll: { name: 'check-square', label: 'Poll', color: colors.warning, bg: colors.warningSoft },
};

export default function LearnScreen() {
  const router = useRouter();
  const searchParams = useLocalSearchParams<{ view?: string; term?: string }>();
  const initialView = searchParams.view === 'modules' || searchParams.view === 'todo' ? searchParams.view : 'path';

  const [activeTab, setActiveTab] = useState<string>(initialView);
  const [selectedTerm, setSelectedTerm] = useState<number | null>(
    ['1', '2', '3', '4'].includes(searchParams.term ?? '') ? Number(searchParams.term) : null
  );
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedSkill, setSelectedSkill] = useState<SkillNodeData | null>(null);

  // Data fetching
  const [library, setLibrary] = useState<ModuleLibrary | null>(
    () => studentReads.peek<ModuleLibrary>('/classes/my-lesson-modules/')?.data ?? null
  );
  const [libraryStatus, setLibraryStatus] = useState<'loading' | 'ready' | 'error'>(() =>
    studentReads.peek('/classes/my-lesson-modules/') ? 'ready' : 'loading'
  );
  const [homework, setHomework] = useState<Homework[]>(
    () => studentReads.peek<{ modules: Homework[] }>('/classes/my-modules/?summary=1')?.data.modules ?? []
  );
  const [refreshing, setRefreshing] = useState(false);

  useJourneyReady('student.learn', libraryStatus === 'ready');

  const loadData = useCallback(async (force = false) => {
    if (force) setRefreshing(true);
    try {
      const [libRes, hwRes] = await Promise.all([
        readGet<ModuleLibrary>('/classes/my-lesson-modules/', { force }),
        readGet<{ modules: Homework[] }>('/classes/my-modules/?summary=1', { force }),
      ]);
      setLibrary(libRes.data);
      setLibraryStatus('ready');
      setHomework(hwRes.data?.modules || []);
    } catch {
      if (!library) setLibraryStatus('error');
    } finally {
      setRefreshing(false);
    }
  }, [library]);

  useReadRefresh(useCallback(() => {
    void loadData(false);
  }, [loadData]));

  // Computed data
  const modules = library?.modules || [];
  const skills = library?.skills || [];

  const pendingHomework = useMemo(() => {
    return homework.filter(
      (h) => !h.progress?.some((p) => p.status === 'completed')
    );
  }, [homework]);

  const filteredModules = useMemo(() => {
    return modules.filter((m) => {
      const matchesTerm = selectedTerm === null || m.term_number === selectedTerm;
      const matchesSearch =
        !searchQuery.trim() ||
        m.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
        (m.skill_name && m.skill_name.toLowerCase().includes(searchQuery.toLowerCase()));
      return matchesTerm && matchesSearch;
    });
  }, [modules, selectedTerm, searchQuery]);

  const tabs = [
    { key: 'path', label: 'Path' },
    { key: 'modules', label: 'Modules', badge: filteredModules.length },
    { key: 'todo', label: 'To-Do', badge: pendingHomework.length },
  ];

  const gradeLevel = library?.grade_level || 7;
  const className = library?.class_name || 'Mathematics';

  return (
    <Screen
      hasBottomTabs
      refreshing={refreshing}
      onRefresh={() => loadData(true)}
    >
      {/* App Header */}
      <AppHeader
        title={`${className} · Grade ${gradeLevel}`}
        subtitle="Your interactive learning path & modules"
      />

      {/* Segmented Control Switcher */}
      <SegmentedControl
        tabs={tabs}
        activeKey={activeTab}
        onChange={(k) => setActiveTab(k)}
        style={styles.segmentedControl}
      />

      {/* VIEW 1: PATH (Branching Skill Tree) */}
      {activeTab === 'path' && (
        <View style={styles.viewContent}>
          <TermStrip
            terms={libraryStatus === 'ready' ? library?.terms : undefined}
            selected={selectedTerm}
            onSelect={(t) => setSelectedTerm(t)}
          />

          <View style={styles.pathHeaderRow}>
            <View style={styles.pathHeaderCopy}>
              <Text style={styles.sectionHeading}>Topic Skill Tree</Text>
              <Text style={styles.sectionSubtitle}>
                Tap a topic to view prerequisites and practice quests
              </Text>
            </View>
          </View>

          {libraryStatus === 'loading' && !library ? (
            <View style={styles.loadingBox}>
              <ActivityIndicator size="large" color={colors.brand} />
              <Text style={styles.loadingText}>Mapping your learning path...</Text>
            </View>
          ) : skills.length === 0 ? (
            <Card style={styles.emptyCard}>
              <Feather name="git-branch" size={36} color={colors.gold} />
              <Text style={styles.emptyTitle}>Path Under Construction</Text>
              <Text style={styles.emptySubtitle}>
                Skills for this term will appear here once released by your teacher.
              </Text>
            </Card>
          ) : (
            <View style={styles.skillsList}>
              {skills
                .filter((s) => selectedTerm === null || s.term_number === selectedTerm)
                .map((skill) => {
                  const pres = masteryPresentation(skill.mastery_p, skill.mastery_status);
                  const isLocked = skill.is_locked;

                  return (
                    <TouchableOpacity
                      key={skill.id}
                      accessibilityRole="button"
                      onPress={() => setSelectedSkill(skill)}
                      style={[
                        styles.skillCard,
                        isLocked && styles.skillCardLocked,
                      ]}
                    >
                      <View style={styles.skillCardTop}>
                        <View style={styles.skillIconBox}>
                          <Feather
                            name={isLocked ? 'lock' : 'award'}
                            size={20}
                            color={isLocked ? colors.muted : colors.brand}
                          />
                        </View>
                        <View style={styles.skillTitleBox}>
                          <Text numberOfLines={1} style={styles.skillDepedCode}>
                            {skill.deped_code || `GRADE ${gradeLevel}`}
                          </Text>
                          <Text numberOfLines={2} style={styles.skillName}>
                            {skill.name}
                          </Text>
                        </View>
                        <SkillStrengthBadge
                          strength={pres.strength}
                          showPips
                          size="sm"
                        />
                      </View>

                      {isLocked ? (
                        <View style={styles.lockRow}>
                          <Feather name="info" size={13} color={colors.muted} />
                          <Text numberOfLines={1} style={styles.lockReasonText}>
                            {skill.lock_reason || 'Complete previous topics to unlock'}
                          </Text>
                        </View>
                      ) : (
                        <View style={styles.skillMetaRow}>
                          <Text style={styles.strengthDetailText}>
                            Status: <Text style={{ fontWeight: '800' }}>{pres.strengthLabel}</Text>
                          </Text>
                          <Feather name="chevron-right" size={16} color={colors.brand} />
                        </View>
                      )}
                    </TouchableOpacity>
                  );
                })}
            </View>
          )}
        </View>
      )}

      {/* VIEW 2: MODULES (Curriculum Lessons) */}
      {activeTab === 'modules' && (
        <View style={styles.viewContent}>
          <TermStrip
            terms={libraryStatus === 'ready' ? library?.terms : undefined}
            selected={selectedTerm}
            onSelect={(t) => setSelectedTerm(t)}
          />

          {/* Search bar */}
          <View style={styles.searchBar}>
            <Feather name="search" size={18} color={colors.muted} />
            <TextInput
              placeholder="Search lessons or topics..."
              placeholderTextColor={colors.muted}
              value={searchQuery}
              onChangeText={setSearchQuery}
              style={styles.searchInput}
            />
            {searchQuery.length > 0 && (
              <TouchableOpacity onPress={() => setSearchQuery('')} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
                <Feather name="x" size={16} color={colors.muted} />
              </TouchableOpacity>
            )}
          </View>

          {filteredModules.length === 0 ? (
            <Card style={styles.emptyCard}>
              <Feather name="book-open" size={36} color={colors.gold} />
              <Text style={styles.emptyTitle}>No Modules Found</Text>
              <Text style={styles.emptySubtitle}>
                {searchQuery
                  ? 'No modules matched your search term.'
                  : 'No lesson modules have been assigned for this term yet.'}
              </Text>
            </Card>
          ) : (
            <View style={styles.modulesList}>
              {filteredModules.map((mod) => {
                const isComplete = mod.is_complete;
                const pct = mod.total_items > 0 ? Math.round((mod.completed_items / mod.total_items) * 100) : 0;

                return (
                  <TouchableOpacity
                    key={mod.id}
                    accessibilityRole="button"
                    onPress={() => {
                      if (!mod.is_locked) {
                        router.push({
                          pathname: '/curriculum/module/[moduleId]',
                          params: { moduleId: mod.id },
                        } as any);
                      }
                    }}
                    style={[
                      styles.moduleCard,
                      mod.is_locked && styles.moduleCardLocked,
                    ]}
                  >
                    <View style={styles.moduleHeader}>
                      <View style={styles.moduleBadgeCircle}>
                        <Feather
                          name={isComplete ? 'check-circle' : mod.is_locked ? 'lock' : 'book'}
                          size={22}
                          color={isComplete ? colors.success : mod.is_locked ? colors.muted : colors.brand}
                        />
                      </View>
                      <View style={styles.moduleTitleBox}>
                        <Text numberOfLines={1} style={styles.moduleEyebrow}>
                          {mod.skill_name || `TERM ${mod.term_number || 1}`}
                        </Text>
                        <Text numberOfLines={2} style={styles.moduleTitle}>
                          {mod.title}
                        </Text>
                      </View>
                      <View style={styles.moduleProgressPill}>
                        <Text style={styles.moduleProgressText}>
                          {isComplete ? 'Done' : `${pct}%`}
                        </Text>
                      </View>
                    </View>

                    {mod.description ? (
                      <Text numberOfLines={2} style={styles.moduleDescription}>
                        {mod.description}
                      </Text>
                    ) : null}

                    {mod.is_locked ? (
                      <View style={styles.moduleLockedBanner}>
                        <Feather name="lock" size={13} color={colors.muted} />
                        <Text numberOfLines={1} style={styles.moduleLockedText}>
                          {mod.lock_reason || 'Complete earlier modules to unlock'}
                        </Text>
                      </View>
                    ) : (
                      <View style={styles.moduleFooterRow}>
                        <Text style={styles.moduleItemsCount}>
                          {mod.completed_items} of {mod.total_items} items completed
                        </Text>
                        <View style={styles.moduleContinueLink}>
                          <Text style={styles.moduleContinueText}>
                            {isComplete ? 'Review' : 'Continue'}
                          </Text>
                          <Feather name="arrow-right" size={14} color={colors.action} />
                        </View>
                      </View>
                    )}
                  </TouchableOpacity>
                );
              })}
            </View>
          )}
        </View>
      )}

      {/* VIEW 3: TO-DO (Homework & Due Quests) */}
      {activeTab === 'todo' && (
        <View style={styles.viewContent}>
          <View style={styles.todoHeaderRow}>
            <View style={styles.pathHeaderCopy}>
              <Text style={styles.sectionHeading}>Pending Assignments</Text>
              <Text style={styles.sectionSubtitle}>
                Quests and activities assigned by your teacher with deadlines
              </Text>
            </View>
          </View>

          {pendingHomework.length === 0 ? (
            <Card style={styles.emptyCard}>
              <Feather name="check-circle" size={40} color={colors.success} />
              <Text style={styles.emptyTitle}>All Caught Up!</Text>
              <Text style={styles.emptySubtitle}>
                You have no pending homework assignments right now. Great work!
              </Text>
            </Card>
          ) : (
            <View style={styles.todoList}>
              {pendingHomework.map((hw) => {
                const isOverdue = hw.progress?.some((p) => p.status === 'overdue');
                const dueDateFormatted = hw.due_date
                  ? new Date(hw.due_date).toLocaleDateString(undefined, {
                      month: 'short',
                      day: 'numeric',
                    })
                  : 'No due date';

                return (
                  <Card key={hw.id} style={styles.todoCard}>
                    <View style={styles.todoCardTop}>
                      <View style={styles.todoIconBox}>
                        <Feather
                          name="clock"
                          size={20}
                          color={isOverdue ? colors.danger : colors.action}
                        />
                      </View>
                      <View style={styles.todoTitleBox}>
                        <Text numberOfLines={1} style={styles.todoSkillLabel}>
                          {hw.skill_name || 'MATH PRACTICE'}
                        </Text>
                        <Text numberOfLines={2} style={styles.todoName}>
                          {hw.name}
                        </Text>
                      </View>
                      <View
                        style={[
                          styles.dueBadge,
                          isOverdue ? styles.dueBadgeOverdue : styles.dueBadgeNormal,
                        ]}
                      >
                        <Text
                          style={[
                            styles.dueBadgeText,
                            isOverdue && styles.dueBadgeTextOverdue,
                          ]}
                        >
                          {isOverdue ? 'Overdue' : dueDateFormatted}
                        </Text>
                      </View>
                    </View>

                    <ChunkyButton
                      title="Start Assignment"
                      variant="primary"
                      size="sm"
                      icon="play"
                      onPress={() => {
                        if (hw.completion_item_id) {
                          router.push({
                            pathname: '/quest/adaptive',
                            params: { questId: hw.id, homeworkId: hw.id },
                          } as any);
                        } else {
                          router.push({
                            pathname: '/curriculum/module/[moduleId]',
                            params: { moduleId: hw.id },
                          } as any);
                        }
                      }}
                      style={styles.todoButton}
                    />
                  </Card>
                );
              })}
            </View>
          )}
        </View>
      )}

      {/* Skill Detail Modal */}
      <Modal
        visible={selectedSkill !== null}
        animationType="slide"
        transparent
        onRequestClose={() => setSelectedSkill(null)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <Text numberOfLines={1} style={styles.modalEyebrow}>
                {selectedSkill?.deped_code || `GRADE ${gradeLevel}`}
              </Text>
              <TouchableOpacity
                onPress={() => setSelectedSkill(null)}
                style={styles.modalCloseBtn}
                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              >
                <Feather name="x" size={20} color={colors.ink} />
              </TouchableOpacity>
            </View>

            {selectedSkill && (
              <View style={styles.modalBody}>
                <Text style={styles.modalTitle}>{selectedSkill.name}</Text>
                {(() => {
                  const pres = masteryPresentation(selectedSkill.mastery_p, selectedSkill.mastery_status);
                  return (
                    <View style={styles.modalStrengthBox}>
                      <Text style={styles.modalStrengthHeading}>Skill Strength</Text>
                      <SkillStrengthBadge
                        strength={pres.strength}
                        showLabel
                        showPips
                        size="md"
                      />
                      <Text style={styles.modalStrengthDesc}>
                        {pres.strength === 'mastered'
                          ? 'You have mastered this skill! Continue practicing to keep your streak.'
                          : pres.strength === 'strong'
                          ? 'Great foundation! Complete a few more practice quests to reach mastery.'
                          : pres.strength === 'learning'
                          ? 'In progress. Review the notes and practice step-by-step.'
                          : 'New topic ready for discovery.'}
                      </Text>
                    </View>
                  );
                })()}

                <View style={styles.modalActions}>
                  <ChunkyButton
                    title="Practice Topic Quests"
                    variant="primary"
                    fullWidth
                    icon="play"
                    onPress={() => {
                      const skillId = selectedSkill.id;
                      setSelectedSkill(null);
                      // Navigate to modules tab filtered by this skill or open directly
                      setActiveTab('modules');
                    }}
                  />
                  <ChunkyButton
                    title="Close"
                    variant="surface"
                    fullWidth
                    onPress={() => setSelectedSkill(null)}
                    style={{ marginTop: space.xs }}
                  />
                </View>
              </View>
            )}
          </View>
        </View>
      </Modal>
    </Screen>
  );
}

const styles = StyleSheet.create({
  segmentedControl: {
    marginVertical: space.xs,
  },
  viewContent: {
    paddingTop: space.xs,
  },
  pathHeaderRow: {
    marginVertical: space.xs,
  },
  pathHeaderCopy: {
    marginBottom: space.xs,
  },
  sectionHeading: {
    ...typography.heading,
    color: colors.ink,
  },
  sectionSubtitle: {
    ...typography.caption,
    color: colors.inkSecondary,
    marginTop: 2,
  },
  loadingBox: {
    paddingVertical: space.xxl,
    alignItems: 'center',
    justifyContent: 'center',
    gap: space.sm,
  },
  loadingText: {
    ...typography.bodySm,
    color: colors.muted,
  },
  emptyCard: {
    paddingVertical: space.xl,
    alignItems: 'center',
    justifyContent: 'center',
    gap: space.xs,
    marginVertical: space.sm,
  },
  emptyTitle: {
    ...typography.heading,
    fontSize: 16,
    color: colors.ink,
  },
  emptySubtitle: {
    ...typography.bodySm,
    color: colors.muted,
    textAlign: 'center',
    paddingHorizontal: space.md,
  },
  skillsList: {
    gap: space.xs + 4,
    marginTop: space.xs,
  },
  skillCard: {
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    borderWidth: 1.5,
    borderColor: colors.line,
    borderBottomWidth: 3,
    borderBottomColor: colors.lineStrong,
    padding: space.sm,
  },
  skillCardLocked: {
    opacity: 0.7,
    backgroundColor: colors.surfaceSubtle,
    borderBottomWidth: 1.5,
    borderBottomColor: colors.line,
  },
  skillCardTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.xs + 2,
  },
  skillIconBox: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: colors.surfaceWhite,
    borderWidth: 1.5,
    borderColor: colors.line,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  skillTitleBox: {
    flex: 1,
    minWidth: 0,
  },
  skillDepedCode: {
    ...typography.caption,
    fontSize: 11,
    color: colors.brand,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  skillName: {
    ...typography.label,
    fontSize: 14,
    color: colors.ink,
    marginTop: 1,
  },
  skillMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: space.xs,
    paddingTop: space.xs - 2,
    borderTopWidth: 1,
    borderTopColor: colors.lineLight,
  },
  strengthDetailText: {
    ...typography.caption,
    color: colors.inkWarm,
  },
  lockRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginTop: space.xs,
    paddingTop: space.xs - 2,
    borderTopWidth: 1,
    borderTopColor: colors.lineLight,
  },
  lockReasonText: {
    ...typography.caption,
    color: colors.muted,
    flex: 1,
  },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surfaceWhite,
    borderRadius: radius.md,
    borderWidth: 1.5,
    borderColor: colors.line,
    paddingHorizontal: space.sm,
    height: 44,
    gap: space.xs,
    marginVertical: space.xs,
  },
  searchInput: {
    flex: 1,
    ...typography.bodySm,
    color: colors.ink,
    paddingVertical: 0,
  },
  modulesList: {
    gap: space.sm,
    marginTop: space.xs,
  },
  moduleCard: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1.5,
    borderColor: colors.line,
    borderBottomWidth: 3.5,
    borderBottomColor: colors.lineStrong,
    padding: space.md,
    ...shadows.sm,
  },
  moduleCardLocked: {
    opacity: 0.65,
    backgroundColor: colors.surfaceSubtle,
    borderBottomWidth: 1.5,
    borderBottomColor: colors.line,
  },
  moduleHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.xs + 2,
  },
  moduleBadgeCircle: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: colors.surfaceWhite,
    borderWidth: 1.5,
    borderColor: colors.line,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  moduleTitleBox: {
    flex: 1,
    minWidth: 0,
  },
  moduleEyebrow: {
    ...typography.caption,
    fontSize: 11,
    fontWeight: '800',
    color: colors.brand,
    textTransform: 'uppercase',
  },
  moduleTitle: {
    ...typography.label,
    fontSize: 15,
    color: colors.ink,
    marginTop: 2,
  },
  moduleProgressPill: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: radius.full,
    backgroundColor: colors.goldSoft,
    borderWidth: 1,
    borderColor: colors.goldLight,
    flexShrink: 0,
  },
  moduleProgressText: {
    ...typography.caption,
    fontSize: 11,
    fontWeight: '800',
    color: colors.goldShade,
    ...typography.tabular,
  },
  moduleDescription: {
    ...typography.caption,
    color: colors.inkSecondary,
    marginTop: space.xs,
    lineHeight: 18,
  },
  moduleFooterRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: space.sm,
    paddingTop: space.xs,
    borderTopWidth: 1,
    borderTopColor: colors.lineLight,
  },
  moduleItemsCount: {
    ...typography.caption,
    color: colors.muted,
  },
  moduleContinueLink: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  moduleContinueText: {
    ...typography.label,
    fontSize: 13,
    color: colors.action,
  },
  moduleLockedBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: space.sm,
    paddingTop: space.xs,
    borderTopWidth: 1,
    borderTopColor: colors.lineLight,
  },
  moduleLockedText: {
    ...typography.caption,
    color: colors.muted,
    flex: 1,
  },
  todoHeaderRow: {
    marginVertical: space.xs,
  },
  todoList: {
    gap: space.sm,
    marginTop: space.xs,
  },
  todoCard: {
    backgroundColor: colors.surface,
  },
  todoCardTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.xs + 2,
    marginBottom: space.sm,
  },
  todoIconBox: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: colors.surfaceWhite,
    borderWidth: 1.5,
    borderColor: colors.line,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  todoTitleBox: {
    flex: 1,
    minWidth: 0,
  },
  todoSkillLabel: {
    ...typography.caption,
    fontSize: 11,
    fontWeight: '800',
    color: colors.action,
    textTransform: 'uppercase',
  },
  todoName: {
    ...typography.label,
    fontSize: 15,
    color: colors.ink,
    marginTop: 1,
  },
  dueBadge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: radius.full,
    borderWidth: 1,
    flexShrink: 0,
  },
  dueBadgeNormal: {
    backgroundColor: colors.warningSoft,
    borderColor: '#FDE68A',
  },
  dueBadgeOverdue: {
    backgroundColor: colors.dangerSoft,
    borderColor: '#FECACA',
  },
  dueBadgeText: {
    ...typography.caption,
    fontSize: 11,
    fontWeight: '800',
    color: colors.warning,
  },
  dueBadgeTextOverdue: {
    color: colors.danger,
  },
  todoButton: {
    marginTop: 2,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(61, 34, 48, 0.55)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: space.md,
  },
  modalCard: {
    width: '100%',
    maxWidth: 400,
    backgroundColor: colors.surface,
    borderRadius: radius.xl,
    borderWidth: 2,
    borderColor: colors.lineStrong,
    padding: space.lg,
    ...shadows.lg,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: space.xs,
  },
  modalEyebrow: {
    ...typography.caption,
    fontWeight: '800',
    color: colors.brand,
    textTransform: 'uppercase',
  },
  modalCloseBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surfaceWhite,
  },
  modalBody: {
    gap: space.md,
  },
  modalTitle: {
    ...typography.title,
    fontSize: 20,
    color: colors.ink,
  },
  modalStrengthBox: {
    backgroundColor: colors.surfaceWhite,
    padding: space.md,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.line,
    gap: space.xs,
    alignItems: 'flex-start',
  },
  modalStrengthHeading: {
    ...typography.caption,
    fontWeight: '800',
    color: colors.inkWarm,
  },
  modalStrengthDesc: {
    ...typography.bodySm,
    color: colors.inkSecondary,
    marginTop: 4,
  },
  modalActions: {
    marginTop: space.xs,
  },
});
