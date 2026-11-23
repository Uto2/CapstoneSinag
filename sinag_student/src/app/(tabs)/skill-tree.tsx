import { topicTitle } from '../../lib/topicTitle';
import { AppAlert, light } from '../../../../sinag_shared/mobileUI';
import { TermRelease } from '../../components/TermStrip';
import React, { useCallback, useMemo, useRef, useState } from 'react';
import {
  View,
  Text,
  ScrollView,
  StyleSheet,
  ActivityIndicator,
  TouchableOpacity,
  Modal,
  Pressable,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import StudentScreen from '../../components/StudentScreen';
import { MaterialIcons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { readGet } from '../../lib/api';
import { studentReads } from '../../lib/serverReads';
import { useJourneyReady } from '../../../../sinag_shared/journeyMetrics';
import { useReadRefresh } from '../../../../sinag_shared/useReadRefresh';
import { Availability, availabilityMessage } from '../../lib/availability';
import IslandAdventure, { adventureAction } from '../../components/IslandAdventure';
import { masteryPresentation, MasteryStatus } from '../../lib/masteryPresentation';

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
  items?: Array<{
    id: string;
    title: string;
    type: string;
    order: number;
    quest_id: string | null;
    is_completed: boolean;
    is_locked?: boolean;
  }>;
  locked_items?: Array<{
    id: string;
    title: string;
    type: string;
    order: number;
    quest_id?: string | null;
    is_completed?: boolean;
    is_locked?: boolean;
  }>;
};

type SkillRelationDetail = {
  id: string;
  name: string;
  display_name?: string;
  term_number: number;
  grade_level: number;
  deped_code?: string;
  week_label?: string;
  is_mastered?: boolean;
  relationship?: 'required_prerequisite' | 'topic_grouping';
  enforced_by_server?: boolean;
};

type SkillNodeData = {
  id: string;
  name: string;
  display_name?: string;
  domain: string;
  deped_code: string;
  week_start?: number | null;
  week_end?: number | null;
  week_label?: string;
  term_number: number;
  grade_level: number;
  parent_skill_id: string | null;
  parent_skill_detail?: SkillRelationDetail | null;
  required_skill_ids: string[];
  required_skills_detail?: SkillRelationDetail[];
  mastery_p: number | null;
  mastery_status?: MasteryStatus;
  is_mastered: boolean;
  is_locked: boolean;
  lock_reason: string | null;
  availability?: Availability;
};

type ModuleLibrary = {
  terms?: TermRelease[];
  class_name: string;
  grade_level: number;
  modules: LessonModule[];
  skills?: SkillNodeData[];
};

type PlayerProfile = { current_xp?: number };

type EnrichedSkillNode = SkillNodeData & {
  islandIndex: number;
  modules: LessonModule[];
  completedModules: number;
  totalModules: number;
  progressRatio: number;
  stars: 0 | 1 | 2 | 3;
  prereqNames: string[];
  parentGroupName: string | null;
};

const MASTERY_GOAL = 0.95;

function getDomainIcon(domain: string, name: string): keyof typeof MaterialIcons.glyphMap {
  const text = `${domain} ${name}`.toLowerCase();
  if (text.includes('geometry') || text.includes('angle') || text.includes('polygon') || text.includes('triangle')) return 'category';
  if (text.includes('stat') || text.includes('probab') || text.includes('data') || text.includes('graph')) return 'pie-chart';
  if (text.includes('algebra') || text.includes('equation') || text.includes('polynomial') || text.includes('linear') || text.includes('expression')) return 'functions';
  if (text.includes('measure') || text.includes('metric') || text.includes('rate')) return 'straighten';
  if (text.includes('set') || text.includes('integer') || text.includes('rational') || text.includes('real') || text.includes('number')) return 'calculate';
  return 'auto-awesome';
}

export default function SkillTreeScreen() {
  const router = useRouter();
  const [selectedTerm, setSelectedTerm] = useState<number | null>(null);
  const [activeSkill, setActiveSkill] = useState<EnrichedSkillNode | null>(null);
  const [library, setLibrary] = useState<ModuleLibrary | null>(
    () => studentReads.peek<ModuleLibrary>('/classes/my-lesson-modules/')?.data ?? null,
  );
  const [loading, setLoading] = useState(() => !studentReads.peek('/classes/my-lesson-modules/'));
  const [error, setError] = useState('');
  const [refreshing, setRefreshing] = useState(false);
  const [playerXp, setPlayerXp] = useState(
    () => studentReads.peek<PlayerProfile>('/auth/profile/')?.data.current_xp ?? 0,
  );
  const sequence = useRef(0);
  const load = useCallback(async (force = false) => {
    const request = ++sequence.current;
    const cached = studentReads.peek<ModuleLibrary>('/classes/my-lesson-modules/');
    if (cached) setLibrary(cached.data);
    setLoading(!cached);
    setError('');
    void readGet<PlayerProfile>('/auth/profile/', { force })
      .then(({ data }) => {
        if (request === sequence.current) setPlayerXp(data.current_xp ?? 0);
      })
      .catch(() => undefined);
    try {
      const { data } = await readGet<ModuleLibrary>('/classes/my-lesson-modules/', { force });
      if (request === sequence.current) setLibrary(data);
    } catch (e: any) {
      if (request !== sequence.current) return;
      setError(e.response?.data?.error || 'Unable to load your curriculum path.');
      if ([401, 403, 404].includes(e.response?.status)) setLibrary(null);
    } finally {
      if (request === sequence.current) {
        setLoading(false);
        setRefreshing(false);
      }
    }
  }, []);

  const onRefresh = useCallback(() => {
    setRefreshing(true);
    void load(true);
  }, [load]);

  useReadRefresh(
    useCallback(() => {
      void load();
      return () => {
        sequence.current += 1;
      };
    }, [load]),
  );

  // Build enriched skill tree nodes (supporting both `library.skills` and module-derived fallback)
  const enrichedSkills = useMemo<EnrichedSkillNode[]>(() => {
    if (!library) return [];
    const mods = library.modules ?? [];
    const rawSkills: SkillNodeData[] = library.skills && library.skills.length > 0
      ? library.skills
      : (() => {
          const map = new Map<string, SkillNodeData>();
          mods.forEach((m, idx) => {
            const key = m.skill_id || m.skill_name || `skill-${idx}`;
            if (!map.has(key)) {
              map.set(key, {
                id: key,
                name: m.skill_name || m.title,
                domain: 'Mathematics',
                deped_code: '',
                term_number: m.term_number ?? 1,
                grade_level: library.grade_level,
                parent_skill_id: null,
                required_skill_ids: [],
                mastery_p: null,
                is_mastered: false,
                is_locked: m.is_locked,
                lock_reason: m.lock_reason,
                availability: m.availability,
              });
            }
          });
          return [...map.values()];
        })();

    const skillById = new Map(rawSkills.map(s => [s.id, s]));

    return rawSkills.map((rawSkill, islandIndex) => {
      const presentation = masteryPresentation(rawSkill.mastery_p, rawSkill.mastery_status);
      const sk = { ...rawSkill, mastery_p: presentation.probability, is_mastered: presentation.mastered };
      const skillModules = mods.filter(
        m => (m.skill_id && m.skill_id === sk.id) || (!m.skill_id && m.skill_name === sk.name),
      );
      const completedModules = skillModules.filter(m => m.is_complete).length;
      const totalModules = skillModules.length;
      const moduleProgress = totalModules > 0 ? completedModules / totalModules : 0;
      const masteryRatio = Math.min(1, (sk.mastery_p ?? 0) / MASTERY_GOAL);
      const progressRatio = Math.max(masteryRatio, moduleProgress * 0.9);

      const stars: 0 | 1 | 2 | 3 = sk.is_mastered
        ? 3
        : progressRatio >= 0.5 || (totalModules > 0 && completedModules === totalModules)
          ? 2
          : progressRatio > 0 || skillModules.some(m => m.completed_items > 0)
            ? 1
            : 0;

      const formatLinkedSkillLabel = (ref: { name: string; display_name?: string; term_number?: number }) => {
        const refLabel = ref.display_name || ref.name;
        return ref.term_number && ref.term_number !== sk.term_number
          ? `${refLabel} (Trimester ${ref.term_number})`
          : refLabel;
      };

      const prereqNames =
        Array.isArray(sk.required_skills_detail) && sk.required_skills_detail.length > 0
          ? sk.required_skills_detail.map(d => formatLinkedSkillLabel(d)).filter(Boolean)
          : sk.required_skill_ids
              .map(id => {
                const found = skillById.get(id);
                return found ? formatLinkedSkillLabel(found) : null;
              })
              .filter((n): n is string => Boolean(n));

      let parentGroupName: string | null = null;
      if (sk.parent_skill_id && !sk.required_skill_ids.includes(sk.parent_skill_id)) {
        const parentRef = sk.parent_skill_detail || skillById.get(sk.parent_skill_id);
        if (parentRef) {
          parentGroupName = formatLinkedSkillLabel(parentRef);
        }
      }

      return {
        ...sk,
        islandIndex: islandIndex + Math.max(0, library.grade_level - 7) * 7,
        modules: skillModules,
        completedModules,
        totalModules,
        progressRatio,
        stars,
        prereqNames,
        parentGroupName,
      };
    });
  }, [library]);

  const filteredSkills = useMemo(
    () => enrichedSkills.filter(s => selectedTerm === null || s.term_number === selectedTerm),
    [enrichedSkills, selectedTerm],
  );

  const adventureTopics = useMemo(() => [...filteredSkills].sort((a, b) =>
    a.term_number - b.term_number || (a.week_start ?? 999) - (b.week_start ?? 999)
  ), [filteredSkills]);

  const openModuleContent = (module: LessonModule, practice = false) => {
    const items = [...(module.items ?? [])].sort((a, b) => a.order - b.order);
    const readingItems = items.filter(item => item.type === 'ai_lesson' || item.type === 'note');
    const reading = practice ? undefined : readingItems.find(item => !item.is_completed);
    if (reading) {
      router.push({ pathname: '/quest/lesson', params: { itemId: reading.id } } as any);
      return;
    }
    const quizzes = items.filter(item => item.type === 'activity' && item.quest_id);
    const quiz = practice ? quizzes[0] : quizzes.find(item => !item.is_completed) ?? quizzes[0];
    if (quiz?.quest_id) {
      router.push({
        pathname: '/quest/quiz',
        params: {
          questId: quiz.quest_id,
          completionItemId: quiz.id,
          ...(practice ? { practice: '1' } : {}),
        },
      } as any);
      return;
    }
    router.push({ pathname: '/curriculum/module/[moduleId]', params: { moduleId: module.id } } as any);
  };

  const playTopic = (topic: EnrichedSkillNode) => {
    const action = adventureAction(topic);
    if (action === 'LOCKED') { setActiveSkill(topic); return; }
    if (action === 'IMPROVE') {
      router.push({ pathname: '/quest/topic', params: { skillId: topic.id } } as any);
      return;
    }
    const lessons = [...topic.modules].sort((a, b) => a.order - b.order);
    const current = action === 'REPLAY'
      ? lessons.find(m => !m.is_locked && m.items?.some(item => item.quest_id))
      : lessons.find(m => !m.is_locked && !m.is_complete) ?? lessons.find(m => !m.is_locked);
    if (!current) { setActiveSkill(topic); return; }
    openModuleContent(current, action === 'REPLAY');
  };

  useJourneyReady('student.skill-tree', !loading && !!library && !error);

  return (
    <StudentScreen style={styles.screen} edges={['top', 'left', 'right']}>
      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color={light.student} />
          <Text style={styles.subtitle}>Preparing your island adventure…</Text>
        </View>
      ) : error && !library ? (
        <View style={styles.center}>
          <MaterialIcons name="explore-off" size={56} color="#E9BC58" />
          <Text style={styles.errorTitle}>{error}</Text>
          <TouchableOpacity style={styles.retry} onPress={() => load(true)}>
            <Text style={{ color: '#FFF', fontWeight: '800' }}>Try Again</Text>
          </TouchableOpacity>
        </View>
      ) : (
        <IslandAdventure
          topics={adventureTopics}
          grade={library?.grade_level}
          xp={playerXp}
          terms={library?.terms}
          selectedTerm={selectedTerm}
          onTerm={setSelectedTerm}
          onDetails={setActiveSkill}
          onPlay={playTopic}
          onRefresh={onRefresh}
          refreshing={refreshing}
          error={error}
        />
      )}

      {/* Interactive Skill Node Inspector Bottom Sheet */}
      <Modal
        visible={activeSkill !== null}
        transparent
        animationType="slide"
        onRequestClose={() => setActiveSkill(null)}
      >
        <View style={styles.modalBackdrop}>
          <Pressable style={StyleSheet.absoluteFill} onPress={() => setActiveSkill(null)} />
          {activeSkill && (
            <SafeAreaView edges={['bottom', 'left', 'right']} style={styles.sheetSafe}>
              <View style={styles.sheetCard}>
                <View style={styles.sheetHandle} />

                {/* Sheet Header */}
                <View style={styles.sheetHeader}>
                  <View
                    style={[
                      styles.sheetIconBox,
                      activeSkill.is_mastered
                        ? { backgroundColor: '#FEF3C7', borderColor: '#F59E0B' }
                        : activeSkill.is_locked
                          ? { backgroundColor: '#F3EFE6', borderColor: '#D6CFC2' }
                          : { backgroundColor: '#FFE9CF', borderColor: '#E9BC58' },
                    ]}
                  >
                    <MaterialIcons
                      name={
                        activeSkill.is_locked
                          ? 'lock'
                          : activeSkill.is_mastered
                            ? 'emoji-events'
                            : getDomainIcon(activeSkill.domain, activeSkill.name)
                      }
                      size={26}
                      color={
                        activeSkill.is_mastered
                          ? '#D97706'
                          : activeSkill.is_locked
                            ? '#78716C'
                            : '#7A304A'
                      }
                    />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.sheetTitle}>{topicTitle(activeSkill.display_name || activeSkill.name)}</Text>
                  </View>
                  <TouchableOpacity
                    accessibilityRole="button"
                    accessibilityLabel="Close topic details"
                    onPress={() => setActiveSkill(null)}
                    style={styles.closeBtn}
                  >
                    <MaterialIcons name="close" size={22} color="#542E43" />
                  </TouchableOpacity>
                </View>

                <ScrollView
                  key={activeSkill.id}
                  style={styles.sheetScroll}
                  contentContainerStyle={styles.sheetScrollContent}
                  showsVerticalScrollIndicator={false}
                >
                  {activeSkill.is_locked && (
                    <View style={styles.lockAlert}>
                      <View style={styles.lockAlertIcon}>
                        <MaterialIcons name="lock-outline" size={20} color="#9A3412" />
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.lockAlertEyebrow}>HOW TO UNLOCK</Text>
                        <Text style={styles.lockAlertTitle}>
                          {activeSkill.availability?.code === 'previous_term_not_mastered'
                            ? 'Complete the previous term'
                            : 'Master the previous topic'}
                        </Text>
                        <Text style={styles.lockAlertBody}>
                          {activeSkill.availability?.detail || availabilityMessage(activeSkill.availability)}
                        </Text>
                      </View>
                    </View>
                  )}
                  <View style={styles.masteryPanel}>
                    <View style={styles.masteryRow}>
                      <View>
                        <Text style={styles.masteryLabel}>TOPIC MASTERY</Text>
                        <Text style={styles.masteryHint}>
                          Keep answering to reach mastery.
                        </Text>
                      </View>
                      <View
                        style={[
                          styles.masteryPill,
                          activeSkill.is_mastered && { backgroundColor: '#DCFCE7' },
                        ]}
                      >
                        <Text
                          style={[
                            styles.masteryPillText,
                            activeSkill.is_mastered && { color: '#15803D' },
                          ]}
                        >
                          {masteryPresentation(activeSkill.mastery_p, activeSkill.mastery_status).label}
                        </Text>
                      </View>
                    </View>
                    <View style={styles.progressTrack}>
                      <View
                        style={[
                          styles.progressFill,
                          {
                            width: `${Math.min(100, Math.round(((activeSkill.mastery_p ?? 0) / MASTERY_GOAL) * 100))}%`,
                            backgroundColor: activeSkill.is_mastered ? '#16A34A' : '#D97706',
                          },
                        ]}
                      />
                    </View>
                  </View>

                  {activeSkill.prereqNames.length > 0 && (
                    <View style={styles.prereqBox}>
                      <Text style={styles.sectionHeader}>PREREQUISITE SKILLS (REQUIRED FOR ACCESS)</Text>
                      <View style={styles.prereqChipsRow}>
                        {activeSkill.prereqNames.map(pName => (
                          <View key={pName} style={styles.prereqChip}>
                            <MaterialIcons name="account-tree" size={13} color="#7A304A" />
                            <Text style={styles.prereqChipText}>{pName}</Text>
                          </View>
                        ))}
                      </View>
                    </View>
                  )}

                  {activeSkill.parentGroupName && (
                    <View style={[styles.prereqBox, { backgroundColor: '#F0FDFA', borderRadius: 12, padding: 10, borderWidth: 1, borderColor: '#CCFBF1' }]}>
                      <Text style={[styles.sectionHeader, { color: '#0F766E', marginBottom: 4 }]}>
                        TOPIC GROUPING / RECOMMENDED SEQUENCE
                      </Text>
                      <View style={styles.prereqChipsRow}>
                        <View style={[styles.prereqChip, { backgroundColor: '#CCFBF1', borderColor: '#99F6E4' }]}>
                          <MaterialIcons name="folder-open" size={13} color="#0F766E" />
                          <Text style={[styles.prereqChipText, { color: '#115E59' }]}>
                            {activeSkill.parentGroupName}
                          </Text>
                        </View>
                      </View>
                      <Text style={{ fontSize: 11, color: '#0F766E', marginTop: 6, fontWeight: '600' }}>
                        Recommended sequence — does not lock access.
                      </Text>
                    </View>
                  )}

                  {(() => {
                    const orderedModules = [...activeSkill.modules].sort((a, b) => a.order - b.order);
                    const allEntries = orderedModules.flatMap(module => {
                      const rawItems = module.is_locked
                        ? (module.locked_items ?? module.items ?? [])
                        : (module.items ?? []);
                      return [...rawItems]
                        .sort((a, b) => a.order - b.order)
                        .map(item => ({
                          item,
                          module,
                          locked: Boolean(activeSkill.is_locked || module.is_locked || item.is_locked),
                        }));
                    });
                    const materials = allEntries.filter(
                      ({ item }) => item.type === 'ai_lesson' || item.type === 'note',
                    );
                    const quizzes = allEntries.filter(
                      ({ item, locked }) => item.type === 'activity' && (locked || Boolean(item.quest_id)),
                    );
                    return <>
                      <Text style={styles.sectionHeader}>LESSONS AND NOTES ({materials.length})</Text>
                      {materials.length === 0 ? (
                        <View style={styles.noModulesBox}>
                          <MaterialIcons name="hourglass-empty" size={28} color="#D97706" />
                          <Text style={styles.noModulesTitle}>No lesson published yet</Text>
                          <Text style={styles.noModulesSub}>Your teacher has not published a lesson or lesson note for this topic.</Text>
                        </View>
                      ) : materials.map(({ item, locked }) => (
                        <TouchableOpacity
                          key={item.id}
                          accessibilityRole="button"
                          accessibilityState={{ disabled: locked }}
                          accessibilityLabel={`${item.type === 'ai_lesson' ? 'Lesson' : 'Lesson note'}: ${item.title}${locked ? ', locked' : ''}`}
                          disabled={locked}
                          activeOpacity={0.85}
                          style={[
                            styles.sheetModuleCard,
                            !locked && item.is_completed && styles.sheetModuleComplete,
                            locked && styles.sheetModuleLocked,
                          ]}
                          onPress={() => {
                            if (locked) return;
                            setActiveSkill(null);
                            router.push({ pathname: '/quest/lesson', params: { itemId: item.id } } as any);
                          }}
                        >
                          <View
                            style={[
                              styles.sheetModuleIcon,
                              locked
                                ? { backgroundColor: '#E7E2DA' }
                                : item.is_completed
                                  ? { backgroundColor: '#DCFCE7' }
                                  : { backgroundColor: '#F4E8FF' },
                            ]}
                          >
                            <MaterialIcons
                              name={locked ? 'lock' : item.is_completed ? 'check-circle' : item.type === 'ai_lesson' ? 'auto-awesome' : 'description'}
                              size={22}
                              color={locked ? '#78716C' : item.is_completed ? '#15803D' : '#7A304A'}
                            />
                          </View>
                          <View style={{ flex: 1 }}>
                            <Text style={[styles.sheetModuleTitle, locked && styles.sheetModuleTitleLocked]}>{item.title}</Text>
                            <Text style={[styles.sheetModuleMeta, locked && styles.sheetModuleMetaLocked]}>
                              {item.type === 'ai_lesson' ? 'Lesson' : 'Lesson note'}
                              {locked ? ' · Locked' : item.is_completed ? ' · Completed' : ''}
                            </Text>
                          </View>
                          <MaterialIcons
                            name={locked ? 'lock-outline' : 'chevron-right'}
                            size={locked ? 20 : 22}
                            color={locked ? '#8A817A' : '#7A304A'}
                          />
                        </TouchableOpacity>
                      ))}

                      <Text style={[styles.sectionHeader, { marginTop: 14 }]}>QUIZZES ({quizzes.length})</Text>
                      {quizzes.length === 0 ? (
                        <View style={styles.noModulesBox}>
                          <MaterialIcons name="quiz" size={26} color="#D97706" />
                          <Text style={styles.noModulesTitle}>No quiz published yet</Text>
                          <Text style={styles.noModulesSub}>Your teacher has not published a quiz for this topic yet.</Text>
                        </View>
                      ) : quizzes.map(({ item, locked }) => (
                        <TouchableOpacity
                          key={item.id}
                          accessibilityRole="button"
                          accessibilityState={{ disabled: locked }}
                          accessibilityLabel={`Quiz: ${item.title}${locked ? ', locked' : ''}`}
                          disabled={locked}
                          activeOpacity={0.85}
                          style={[
                            styles.sheetModuleCard,
                            !locked && item.is_completed && styles.sheetModuleComplete,
                            locked && styles.sheetModuleLocked,
                          ]}
                          onPress={() => {
                            if (locked || !item.quest_id) return;
                            setActiveSkill(null);
                            router.push({
                              pathname: '/quest/quiz',
                              params: {
                                questId: item.quest_id,
                                completionItemId: item.id,
                              },
                            } as any);
                          }}
                        >
                          <View
                            style={[
                              styles.sheetModuleIcon,
                              locked
                                ? { backgroundColor: '#E7E2DA' }
                                : item.is_completed
                                  ? { backgroundColor: '#DCFCE7' }
                                  : { backgroundColor: '#FFE9CF' },
                            ]}
                          >
                            <MaterialIcons
                              name={locked ? 'lock' : item.is_completed ? 'check-circle' : 'quiz'}
                              size={22}
                              color={locked ? '#78716C' : item.is_completed ? '#15803D' : '#7A304A'}
                            />
                          </View>
                          <View style={{ flex: 1 }}>
                            <Text style={[styles.sheetModuleTitle, locked && styles.sheetModuleTitleLocked]}>{item.title}</Text>
                            <Text style={[styles.sheetModuleMeta, locked && styles.sheetModuleMetaLocked]}>
                              Quiz{locked ? ' · Locked' : item.is_completed ? ' · Completed' : ' · Tap to start'}
                            </Text>
                          </View>
                          <MaterialIcons
                            name={locked ? 'lock-outline' : 'chevron-right'}
                            size={locked ? 20 : 22}
                            color={locked ? '#8A817A' : '#7A304A'}
                          />
                        </TouchableOpacity>
                      ))}
                    </>;
                  })()}
                </ScrollView>
              </View>
            </SafeAreaView>
          )}
        </View>
      </Modal>
    </StudentScreen>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#B8DDEB' },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 28 },
  errorTitle: { color: '#542E43', fontSize: 15, fontWeight: '700', textAlign: 'center', marginTop: 12 },
  retry: {
    marginTop: 16,
    backgroundColor: light.student,
    borderRadius: 999,
    paddingHorizontal: 24,
    paddingVertical: 12,
    minHeight: 48,
    justifyContent: 'center',
  },

  subtitle: { color: '#6E5A4F', fontSize: 12.5, lineHeight: 18, marginTop: 4 },

  // Bottom Sheet Modal
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(28, 25, 23, 0.52)',
    justifyContent: 'flex-end',
  },
  sheetSafe: {
    width: '100%',
    maxHeight: '88%',
    backgroundColor: '#FFFDF8',
    borderTopLeftRadius: 26,
    borderTopRightRadius: 26,
    borderTopWidth: 2,
    borderColor: '#E9BC58',
    overflow: 'hidden',
  },
  sheetCard: {
    backgroundColor: '#FFFDF8',
    flexShrink: 1,
    borderTopLeftRadius: 26,
    borderTopRightRadius: 26,
    paddingHorizontal: 20,
    paddingTop: 10,
    paddingBottom: 10,
  },
  sheetHandle: {
    width: 42,
    height: 5,
    borderRadius: 3,
    backgroundColor: '#D6CFC2',
    alignSelf: 'center',
    marginBottom: 14,
  },
  sheetHeader: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 14 },
  sheetScroll: { flexShrink: 1 },
  sheetScrollContent: { paddingTop: 2, paddingBottom: 18 },
  sheetIconBox: {
    width: 52,
    height: 52,
    borderRadius: 16,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sheetEyebrow: { color: '#8C4A27', fontSize: 10, fontWeight: '800', letterSpacing: 0.6 },
  sheetTitle: { color: '#3D2230', fontSize: 18, fontWeight: '900', marginTop: 2 },
  closeBtn: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: '#FFE9CF',
    alignItems: 'center',
    justifyContent: 'center',
  },

  masteryPanel: {
    backgroundColor: '#FFF6E5',
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: '#E9BC58',
    marginBottom: 12,
  },
  masteryRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  masteryLabel: { color: '#7A304A', fontSize: 10.5, fontWeight: '800', letterSpacing: 0.6 },
  masteryHint: { color: '#6E5A4F', fontSize: 11.5, marginTop: 2 },
  masteryPill: {
    backgroundColor: '#FFE9CF',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
  },
  masteryPillText: { color: '#7A304A', fontSize: 12, fontWeight: '900' },
  progressTrack: {
    height: 8,
    backgroundColor: '#EAD7B7',
    borderRadius: 4,
    overflow: 'hidden',
    marginTop: 10,
  },
  progressFill: { height: '100%', borderRadius: 4 },

  lockAlert: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
    backgroundColor: '#FFF7ED',
    borderColor: '#FED7AA',
    borderWidth: 1,
    borderRadius: 16,
    padding: 14,
    marginBottom: 12,
  },
  lockAlertIcon: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: '#FFEDD5',
    alignItems: 'center',
    justifyContent: 'center',
  },
  lockAlertEyebrow: { color: '#C2410C', fontSize: 9.5, fontWeight: '900', letterSpacing: 0.8 },
  lockAlertTitle: { color: '#7C2D12', fontSize: 14, fontWeight: '900', marginTop: 2 },
  lockAlertBody: { color: '#9A3412', fontSize: 12, marginTop: 4, lineHeight: 17 },

  prereqBox: { marginBottom: 12 },
  sectionHeader: {
    color: '#785A46',
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.8,
    marginBottom: 8,
    marginTop: 4,
  },
  prereqChipsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  prereqChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#F8E2E5',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
  },
  prereqChipText: { color: '#7A304A', fontSize: 11.5, fontWeight: '700' },

  noModulesBox: {
    padding: 20,
    backgroundColor: '#FFF9EE',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#EAD7B7',
    alignItems: 'center',
  },
  noModulesTitle: { color: '#3D2230', fontSize: 14, fontWeight: '800', marginTop: 6 },
  noModulesSub: { color: '#6E5A4F', fontSize: 12, textAlign: 'center', marginTop: 3 },

  sheetModuleCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: '#FFFDF8',
    borderRadius: 15,
    padding: 13,
    marginBottom: 8,
    borderWidth: 1.5,
    borderColor: '#E9BC58',
  },
  sheetModuleComplete: { backgroundColor: '#F0FDF4', borderColor: '#86EFAC' },
  sheetModuleLocked: { backgroundColor: '#F5F2EC', borderColor: '#DDD6CC' },
  sheetModuleIcon: {
    width: 42,
    height: 42,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sheetModuleTitle: { color: '#3D2230', fontSize: 14, fontWeight: '800' },
  sheetModuleTitleLocked: { color: '#625B55' },
  sheetModuleMeta: { color: '#6E5A4F', fontSize: 11.5, marginTop: 2 },
  sheetModuleMetaLocked: { color: '#8A817A' },
});
