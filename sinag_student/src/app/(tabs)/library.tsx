import { AppAlert as Alert, LightArt } from '../../../../sinag_shared/mobileUI';
import TermStrip, { TermRelease } from '../../components/TermStrip';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import StudentScreen from '../../components/StudentScreen';
import { Feather, MaterialIcons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { readGet } from '../../lib/api';
import { studentReads } from '../../lib/serverReads';
import { useJourneyReady } from '../../../../sinag_shared/journeyMetrics';
import { useReadRefresh } from '../../../../sinag_shared/useReadRefresh';
import { Availability, availabilityMessage } from '../../lib/availability';
import { RemediationPlan, canOpenAssignment, remediationRoute, outcomeText } from '../../lib/remediation';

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
  items: LessonItem[];
};

type ModuleLibrary = {
  terms?: TermRelease[];
  class_id: string;
  class_name: string;
  grade_level: number;
  modules: LessonModule[];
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

// ── Helpers ───────────────────────────────────────────────────────────────────
const ITEM_ICONS: Record<ItemType, { name: string; label: string; color: string; bg: string }> = {
  note: { name: 'menu-book', label: 'Note', color: '#7A304A', bg: '#FFE9CF' },
  ai_lesson: { name: 'auto-awesome', label: 'AI Lesson', color: '#9A4260', bg: '#F8E2E5' },
  activity: { name: 'sports-esports', label: 'Quest', color: '#C2410C', bg: '#FFEDD5' },
  resource: { name: 'link', label: 'Link', color: '#047857', bg: '#D1FAE5' },
  poll: { name: 'poll', label: 'Poll', color: '#B45309', bg: '#FEF3C7' },
};

function SvgProgressRing({ pct }: { pct: number }) {
  const size = 48;
  const stroke = 4.5;
  const r = (size - stroke) / 2;
  const circ = 2 * Math.PI * r;
  const clamped = Math.min(1, Math.max(0, pct));
  const offset = circ * (1 - clamped);
  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <Svg width={size} height={size} style={StyleSheet.absoluteFill}>
        <Circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          stroke="#F2DFBE"
          strokeWidth={stroke}
          fill="none"
        />
        {clamped > 0 && (
          <Circle
            cx={size / 2}
            cy={size / 2}
            r={r}
            stroke="#7A304A"
            strokeWidth={stroke}
            strokeDasharray={`${circ} ${circ}`}
            strokeDashoffset={offset}
            strokeLinecap="round"
            fill="none"
            transform={`rotate(-90 ${size / 2} ${size / 2})`}
          />
        )}
      </Svg>
      <Text style={{ fontSize: 11, fontWeight: '900', color: '#7A304A' }}>
        {Math.round(clamped * 100)}%
      </Text>
    </View>
  );
}

function formatDueRelative(iso: string | null): { label: string; urgent: boolean } {
  if (!iso) return { label: 'Flexible due date', urgent: false };
  const dueMs = new Date(iso).getTime();
  const diff = dueMs - Date.now();
  if (diff <= 0) {
    return { label: `Due ${new Date(iso).toLocaleDateString()}`, urgent: true };
  }
  const days = Math.floor(diff / 86400000);
  const hours = Math.floor((diff % 86400000) / 3600000);
  if (days === 0) return { label: `Due in ${Math.max(1, hours)}h`, urgent: true };
  if (days <= 2) return { label: `Due in ${days}d ${hours}h`, urgent: true };
  return { label: `Due ${new Date(iso).toLocaleDateString()}`, urgent: false };
}

// ── Module Card ───────────────────────────────────────────────────────────────
function ModuleCard({ module, onPress }: { module: LessonModule; onPress: () => void }) {
  const pct = module.total_items > 0 ? module.completed_items / module.total_items : 0;

  if (module.is_locked) {
    const lockMsg = availabilityMessage(module.availability);
    return (
      <TouchableOpacity
        activeOpacity={0.85}
        onPress={() => Alert.alert('Module locked', lockMsg)}
        style={styles.cardLocked}
      >
        <View style={styles.lockIcon}>
          <Feather
            name={module.lock_reason === 'scheduled_release' ? 'clock' : 'lock'}
            size={20}
            color="#8A675C"
          />
        </View>
        <View style={styles.cardBody}>
          <View style={styles.cardTopMeta}>
            {module.term_number ? (
              <Text style={styles.termTag}>TERM {module.term_number}</Text>
            ) : null}
          </View>
          <Text style={[styles.cardTitle, { color: '#6E5A4F' }]} numberOfLines={2}>
            {module.title}
          </Text>
          {module.description ? (
            <Text style={styles.cardDesc} numberOfLines={1}>
              {module.description}
            </Text>
          ) : null}
          <View style={styles.lockBadge}>
            <MaterialIcons
              name={module.lock_reason === 'scheduled_release' ? 'schedule' : 'lock-outline'}
              size={12}
              color="#8A675C"
            />
            <Text style={styles.lockBadgeText} numberOfLines={2}>
              {lockMsg}
            </Text>
          </View>
        </View>
      </TouchableOpacity>
    );
  }

  return (
    <TouchableOpacity
      style={[styles.card, module.is_complete && styles.cardComplete]}
      onPress={onPress}
      activeOpacity={0.85}
    >
      {module.is_complete ? (
        <View style={[styles.progressArea, { backgroundColor: '#DCFCE7' }]}>
          <MaterialIcons name="check-circle" size={28} color="#16A34A" />
        </View>
      ) : (
        <View style={styles.progressArea}>
          <SvgProgressRing pct={pct} />
        </View>
      )}
      <View style={styles.cardBody}>
        <Text style={styles.cardTitle} numberOfLines={2}>
          {module.title}
        </Text>
        {module.description ? (
          <Text style={styles.cardDesc} numberOfLines={1}>
            {module.description}
          </Text>
        ) : null}

        {/* Mini horizontal progress bar */}
        {module.total_items > 0 && (
          <View style={styles.inlineBarWrap}>
            <View style={styles.inlineBarTrack}>
              <View
                style={[
                  styles.inlineBarFill,
                  {
                    width: `${Math.min(100, Math.round(pct * 100))}%`,
                    backgroundColor: module.is_complete ? '#16A34A' : '#7A304A',
                  },
                ]}
              />
            </View>
            <Text style={styles.itemCount}>
              {module.completed_items}/{module.total_items}
            </Text>
          </View>
        )}

        {module.items.some(i => i.type === 'ai_lesson') && (
          <View style={styles.aiModuleBadge}>
            <MaterialIcons name="auto-awesome" size={12} color="#7E22CE" />
            <Text style={styles.aiModuleBadgeText}>AI Remedial Lesson Included</Text>
          </View>
        )}
        <View style={styles.itemMeta}>
          {module.total_items === 0 && (
            <Text style={styles.itemCountMuted}>No published activities yet</Text>
          )}
          <View style={styles.typeBadges}>
            {(['note', 'ai_lesson', 'activity', 'resource', 'poll'] as ItemType[])
              .filter(t => module.items.some(i => i.type === t))
              .map(t => {
                const cfg = ITEM_ICONS[t];
                const count = module.items.filter(i => i.type === t).length;
                return (
                  <View key={t} style={[styles.typeBadge, { backgroundColor: cfg.bg }]}>
                    <MaterialIcons name={cfg.name as any} size={11} color={cfg.color} />
                    <Text style={[styles.typeBadgeLabel, { color: cfg.color }]}>
                      {count > 1 ? `${count} ${cfg.label}s` : cfg.label}
                    </Text>
                  </View>
                );
              })}
          </View>
        </View>
      </View>
      <View style={styles.chevronCircle}>
        <MaterialIcons
          name="chevron-right"
          size={20}
          color={module.is_complete ? '#15803D' : '#7A304A'}
        />
      </View>
    </TouchableOpacity>
  );
}

// ── Screen ────────────────────────────────────────────────────────────────────
export default function LibraryScreen() {
  const router = useRouter();
  const [expandedTopics, setExpandedTopics] = useState<Set<string>>(() => new Set());
  const [selectedTerm, setSelectedTerm] = useState<number | null>(null);
  const [activeTab, setActiveTab] = useState<'modules' | 'homework' | 'remedial'>('modules');
  const [searchQuery, setSearchQuery] = useState('');
  const { term, tab } = useLocalSearchParams<{ term?: string; tab?: string }>();

  useEffect(() => {
    if (tab === 'homework' || tab === 'modules' || tab === 'remedial') {
      setActiveTab(tab);
    }
  }, [tab]);

  const [remediations, setRemediations] = useState<RemediationPlan[]>([]);
  const [remediationsLoading, setRemediationsLoading] = useState(false);

  useEffect(() => {
    setSelectedTerm(['1', '2', '3'].includes(term ?? '') ? Number(term) : null);
  }, [term]);

  const [library, setLibrary] = useState<ModuleLibrary | null>(
    () => studentReads.peek<ModuleLibrary>('/classes/my-lesson-modules/')?.data ?? null,
  );
  const [loading, setLoading] = useState(() => !studentReads.peek('/classes/my-lesson-modules/'));
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [homework, setHomework] = useState<Homework[]>(
    () => studentReads.peek<{ modules: Homework[] }>('/classes/my-modules/?summary=1')?.data.modules ?? [],
  );
  const [homeworkError, setHomeworkError] = useState('');
  const [homeworkLoading, setHomeworkLoading] = useState(
    () => !studentReads.peek('/classes/my-modules/?summary=1'),
  );

  const requestSequence = useRef(0);
  const load = useCallback(async (refresh = false) => {
    const sequence = ++requestSequence.current;
    const current = () => sequence === requestSequence.current;
    const cached = studentReads.peek<ModuleLibrary>('/classes/my-lesson-modules/');
    const cachedHomework = studentReads.peek<{ modules: Homework[] }>('/classes/my-modules/?summary=1');
    if (cached) setLibrary(cached.data);
    if (cachedHomework) setHomework(cachedHomework.data.modules);
    setHomeworkLoading(!cachedHomework);
    refresh ? setRefreshing(true) : setLoading(!cached);
    setError('');
    setHomeworkError('');
    try {
      await Promise.all([
        readGet<ModuleLibrary>('/classes/my-lesson-modules/', { force: refresh })
          .then(({ data }) => {
            if (current()) {
              setLibrary(data);
              setLoading(false);
            }
          })
          .catch(err => {
            if (!current()) return;
            setError(err.response?.data?.error || 'Unable to refresh your curriculum.');
            if (!cached || [401, 403, 404].includes(err.response?.status)) setLibrary(null);
            setLoading(false);
          }),
        readGet<{ modules: Homework[] }>('/classes/my-modules/?summary=1', { force: refresh })
          .then(({ data }) => {
            if (current()) {
              setHomework(data.modules);
              setHomeworkLoading(false);
            }
          })
          .catch(() => {
            if (current()) {
              setHomework([]);
              setHomeworkLoading(false);
              setHomeworkError('Homework could not be loaded. Pull down to retry.');
            }
          }),
        readGet<RemediationPlan[]>('/remediations/', { force: refresh })
          .then(({ data }) => {
            if (current()) {
              const released = (Array.isArray(data) ? data : []).filter(
                (p) => p.state !== 'awaiting_teacher' && Boolean(p.released_at || p.practice || p.followup),
              );
              setRemediations(released);
              setRemediationsLoading(false);
            }
          })
          .catch(() => {
            if (current()) {
              setRemediations([]);
              setRemediationsLoading(false);
            }
          }),
      ]);
    } catch (e: any) {
      if (current()) setError(e.response?.data?.error || 'Unable to load your curriculum.');
    } finally {
      if (current()) {
        setLoading(false);
        setRefreshing(false);
      }
    }
  }, []);

  useReadRefresh(
    useCallback(() => {
      void load();
      return () => {
        requestSequence.current += 1;
      };
    }, [load]),
  );

  const total = library?.modules.length ?? 0;
  const completed = library?.modules.filter(m => m.is_complete).length ?? 0;

  // Filtered modules by term + search query, grouped by skill topic
  const filteredModules = useMemo(() => {
    const list = library?.modules ?? [];
    const q = searchQuery.trim().toLowerCase();
    return list.filter(mod => {
      if (selectedTerm === null && library?.terms?.some(term => term.term_number === mod.term_number && term.is_locked)) return false;
      if (selectedTerm !== null && mod.term_number !== selectedTerm) return false;
      if (!q) return true;
      return (
        mod.title.toLowerCase().includes(q) ||
        mod.skill_name.toLowerCase().includes(q) ||
        (mod.description && mod.description.toLowerCase().includes(q))
      );
    });
  }, [library?.modules, library?.terms, selectedTerm, searchQuery]);

  const groupedBySkill = useMemo(() => {
    const groups = new Map<string, { key: string; skillName: string; termNumber?: number; modules: LessonModule[] }>();
    for (const mod of filteredModules) {
      const name = mod.skill_name || 'General Topic';
      const key = String(mod.term_number ?? 0) + ':' + name;
      const existing = groups.get(key);
      if (existing) {
        existing.modules.push(mod);
      } else {
        groups.set(key, {
          key,
          skillName: name,
          termNumber: mod.term_number,
          modules: [mod],
        });
      }
    }
    return [...groups.values()];
  }, [filteredModules]);

  const pendingHomework = useMemo(
    () => homework.filter(h => (h.progress[0]?.status || 'pending') !== 'completed'),
    [homework],
  );
  const completedHomework = useMemo(
    () => homework.filter(h => h.progress[0]?.status === 'completed'),
    [homework],
  );

  useJourneyReady('student.library', !loading && !!library && !error);

  return (
    <StudentScreen style={styles.screen} edges={['top', 'left', 'right']}>
      {/* Top Header Card with Offline Pill + Progress Badge */}
      <View style={styles.header}>
        <View style={styles.headerCopy}>
          <Text style={styles.headerTitle}>Study Library</Text>
          <Text style={styles.headerSub} numberOfLines={1}>
            {library ? `Grade ${library.grade_level} · ${library.class_name}` : 'Modules & Homework Quests'}
          </Text>
        </View>

        <View style={styles.headerRight}>
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel="Offline learning and saved work"
            onPress={() => router.push('/offline' as any)}
            style={styles.offlineBtn}
          >
            <Feather name="download-cloud" size={14} color="#7A304A" />
            <Text style={styles.offlineBtnText}>Offline</Text>
          </TouchableOpacity>
          <TouchableOpacity accessibilityRole="button" accessibilityLabel="Explore math tools, not graded" onPress={()=>router.push('/math-tools' as any)} style={styles.offlineBtn}><MaterialIcons name="architecture" size={17} color="#7A304A"/><Text style={styles.offlineBtnText}>Math studio</Text></TouchableOpacity>

          {library && (
            <View style={styles.overallBadge}>
              <Text style={styles.overallNum}>
                {completed}/{total}
              </Text>
              <Text style={styles.overallLabel}>DONE</Text>
            </View>
          )}
        </View>
      </View>

      {/* Segmented Switcher: Modules, Homework & Remedial */}
      <View style={styles.segmentContainer}>
        <TouchableOpacity
          accessibilityRole="tab"
          accessibilityState={{ selected: activeTab === 'modules' }}
          onPress={() => setActiveTab('modules')}
          style={[styles.segmentTab, activeTab === 'modules' && styles.segmentTabActive]}
        >
          <MaterialIcons
            name="menu-book"
            size={16}
            color={activeTab === 'modules' ? '#FFFFFF' : '#542E43'}
          />
          <Text style={[styles.segmentText, activeTab === 'modules' && styles.segmentTextActive]}>
            Modules ({total})
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          accessibilityRole="tab"
          accessibilityState={{ selected: activeTab === 'homework' }}
          onPress={() => setActiveTab('homework')}
          style={[styles.segmentTab, activeTab === 'homework' && styles.segmentTabActive]}
        >
          <MaterialIcons
            name="assignment"
            size={16}
            color={activeTab === 'homework' ? '#FFFFFF' : '#542E43'}
          />
          <Text style={[styles.segmentText, activeTab === 'homework' && styles.segmentTextActive]}>
            Homework
          </Text>
          {pendingHomework.length > 0 && (
            <View
              style={[
                styles.homeworkCountPill,
                activeTab === 'homework' && { backgroundColor: '#FDE68A' },
              ]}
            >
              <Text
                style={[
                  styles.homeworkCountText,
                  activeTab === 'homework' && { color: '#78350F' },
                ]}
              >
                {pendingHomework.length}
              </Text>
            </View>
          )}
        </TouchableOpacity>

        <TouchableOpacity
          accessibilityRole="tab"
          accessibilityState={{ selected: activeTab === 'remedial' }}
          onPress={() => setActiveTab('remedial')}
          style={[
            styles.segmentTab,
            activeTab === 'remedial' && { backgroundColor: '#7E22CE' },
          ]}
        >
          <MaterialIcons
            name="auto-awesome"
            size={16}
            color={activeTab === 'remedial' ? '#FFFFFF' : '#7E22CE'}
          />
          <Text
            style={[
              styles.segmentText,
              { color: activeTab === 'remedial' ? '#FFFFFF' : '#7E22CE' },
              activeTab === 'remedial' && styles.segmentTextActive,
            ]}
          >
            Remedial
          </Text>
          {remediations.length > 0 && (
            <View
              style={[
                styles.homeworkCountPill,
                { backgroundColor: activeTab === 'remedial' ? '#F3E8FF' : '#7E22CE' },
              ]}
            >
              <Text
                style={[
                  styles.homeworkCountText,
                  { color: activeTab === 'remedial' ? '#7E22CE' : '#FFFFFF' },
                ]}
              >
                {remediations.length}
              </Text>
            </View>
          )}
        </TouchableOpacity>
      </View>

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color="#7A304A" />
          <Text style={styles.loadingText}>Loading your study library…</Text>
        </View>
      ) : error && !library ? (
        <View style={styles.center}>
          <MaterialIcons name="menu-book" size={64} color="#EFCB76" />
          <Text style={styles.errorText}>{error}</Text>
          <TouchableOpacity style={styles.retryBtn} onPress={() => load(true)}>
            <Text style={styles.retryText}>Try Again</Text>
          </TouchableOpacity>
        </View>
      ) : (
        <ScrollView
          style={styles.list}
          contentContainerStyle={{ paddingBottom: 32, paddingTop: 4 }}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => load(true)} />}
          showsVerticalScrollIndicator={false}
        >
          {!!error && (
            <Text accessibilityRole="alert" style={[styles.errorText, { marginHorizontal: 18, marginBottom: 8 }]}>
              {error} Showing previously loaded content.
            </Text>
          )}

          {activeTab === 'modules' ? (
            <>
              {remediations.length > 0 && (
                <TouchableOpacity
                  accessibilityRole="button"
                  accessibilityLabel="Open teacher remedial interventions"
                  onPress={() => setActiveTab('remedial')}
                  style={styles.remedialAlertBanner}
                >
                  <View style={styles.remedialAlertIcon}>
                    <MaterialIcons name="auto-awesome" size={20} color="#7E22CE" />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.remedialAlertTitle}>
                      Teacher Remedial Intervention Ready ({remediations.length})
                    </Text>
                    <Text style={styles.remedialAlertSub} numberOfLines={1}>
                      Practice assigned for: {remediations[0]?.skill_name || 'recorded gaps'}
                    </Text>
                  </View>
                  <MaterialIcons name="chevron-right" size={22} color="#7E22CE" />
                </TouchableOpacity>
              )}
              <TermStrip terms={library?.terms} selected={selectedTerm} onSelect={setSelectedTerm} />

              {/* Search Bar */}
              <View style={styles.searchBar}>
                <Feather name="search" size={16} color="#8A675C" />
                <TextInput
                  value={searchQuery}
                  onChangeText={setSearchQuery}
                  placeholder="Search modules or DepEd topics…"
                  placeholderTextColor="#9A8478"
                  style={styles.searchInput}
                />
                {searchQuery.length > 0 && (
                  <TouchableOpacity
                    accessibilityRole="button"
                    accessibilityLabel="Clear search"
                    onPress={() => setSearchQuery('')}
                  >
                    <MaterialIcons name="cancel" size={18} color="#8A675C" />
                  </TouchableOpacity>
                )}
              </View>

              {library?.modules.length === 0 ? (
                <View style={styles.emptyBox}>
                  <MaterialIcons name="hourglass-empty" size={48} color="#E9BC58" />
                  <Text style={styles.emptyTitle}>No modules published yet</Text>
                  <Text style={styles.emptySub}>
                    Your teacher hasn’t published any learning modules for this class yet.
                  </Text>
                </View>
              ) : filteredModules.length === 0 ? (
                <View style={styles.emptyBox}>
                  <MaterialIcons name="filter-list-off" size={44} color="#E9BC58" />
                  <Text style={styles.emptyTitle}>No matching modules</Text>
                  <Text style={styles.emptySub}>
                    Try clearing your search or selecting “All Terms” above.
                  </Text>
                </View>
              ) : (
                <View style={styles.groupsContainer}>
                  {groupedBySkill.map(group => {
                    const doneInGroup = group.modules.filter(m => m.is_complete).length;
                    const expanded = expandedTopics.has(group.key) || !!searchQuery.trim();
                    return (
                      <View key={group.key} style={styles.skillGroup}>
                        <TouchableOpacity style={styles.skillGroupHeader} accessibilityRole="button"
                          accessibilityLabel={group.skillName} accessibilityState={{ expanded }}
                          onPress={() => setExpandedTopics(current => {
                            const next = new Set(current);
                            if (next.has(group.key)) next.delete(group.key); else next.add(group.key);
                            return next;
                          })}>
                          <View style={styles.skillGroupIcon}>
                            <MaterialIcons name="auto-stories" size={15} color="#7A304A" />
                          </View>
                          <View style={{ flex: 1 }}>
                            <Text style={styles.skillGroupTitle} numberOfLines={1}>
                              {group.skillName}
                            </Text>
                            {group.termNumber ? (
                              <Text style={styles.skillGroupSub}>Term {group.termNumber}</Text>
                            ) : null}
                          </View>
                          <View style={styles.skillGroupPill}>
                            <Text style={styles.skillGroupPillText}>
                              {doneInGroup}/{group.modules.length} done
                            </Text>
                          </View>
                          <MaterialIcons name={expanded ? "expand-less" : "expand-more"} size={22} color="#7A304A" />
                        </TouchableOpacity>

                        {expanded && <View style={styles.moduleList}>
                          {group.modules.map(mod => (
                            <ModuleCard
                              key={mod.id}
                              module={mod}
                              onPress={() =>
                                router.push({
                                  pathname: '/curriculum/module/[moduleId]',
                                  params: { moduleId: mod.id },
                                } as any)
                              }
                            />
                          ))}
                        </View>}
                      </View>
                    );
                  })}
                </View>
              )}
            </>
          ) : activeTab === 'homework' ? (
            <View style={{ paddingHorizontal: 16, paddingTop: 6 }}>
              {/* Homework Hero Banner */}
              <View style={styles.banner}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.bannerLabel}>ASSIGNED QUESTS</Text>
                  <Text style={styles.bannerGrade}>Practice & Earn Bonus XP</Text>
                  <Text style={styles.bannerClass}>
                    Complete your teacher’s assigned quests to boost your BKT skill mastery and class rank.
                  </Text>
                </View>
                <LightArt size={76} />
              </View>

              {homeworkLoading ? (
                <View style={{ paddingVertical: 32, alignItems: 'center' }}>
                  <ActivityIndicator accessibilityLabel="Loading homework" color="#7A304A" size="large" />
                  <Text style={styles.loadingText}>Loading assigned homework…</Text>
                </View>
              ) : homeworkError ? (
                <Text style={styles.errorText}>{homeworkError}</Text>
              ) : homework.length === 0 ? (
                <View style={styles.emptyBox}>
                  <MaterialIcons name="assignment-turned-in" size={48} color="#E9BC58" />
                  <Text style={styles.emptyTitle}>All caught up!</Text>
                  <Text style={styles.emptySub}>
                    No released homework quests for this class right now.
                  </Text>
                </View>
              ) : (
                <>
                  {pendingHomework.length > 0 && (
                    <View style={{ marginBottom: 18 }}>
                      <Text style={styles.hwSectionTitle}>
                        To Do ({pendingHomework.length})
                      </Text>
                      <View style={styles.moduleList}>
                        {pendingHomework.map(quest => {
                          const status = quest.progress[0]?.status || 'pending';
                          const isLocked = quest.availability?.available === false;
                          const dueInfo = formatDueRelative(quest.due_date);
                          return (
                            <TouchableOpacity
                              key={quest.id}
                              style={[
                                styles.card,
                                status === 'overdue' && { borderColor: '#F59E0B', backgroundColor: '#FFFBEB' },
                              ]}
                              accessibilityLabel={`Open homework: ${quest.name}`}
                              onPress={() =>
                                isLocked
                                  ? Alert.alert('Homework locked', availabilityMessage(quest.availability))
                                  : router.push({
                                      pathname: '/quest/splash',
                                      params: {
                                        questId: quest.id,
                                        assignmentId: quest.assignment_id,
                                        ...(quest.completion_item_id
                                          ? { completionItemId: quest.completion_item_id }
                                          : {}),
                                      },
                                    } as any)
                              }
                            >
                              <View
                                style={[
                                  styles.hwIconBox,
                                  status === 'overdue'
                                    ? { backgroundColor: '#FEF3C7' }
                                    : { backgroundColor: '#FFE9CF' },
                                ]}
                              >
                                <MaterialIcons
                                  name={
                                    isLocked
                                      ? 'lock'
                                      : status === 'overdue'
                                        ? 'Notification-important' as any
                                        : 'sports-esports'
                                  }
                                  size={24}
                                  color={status === 'overdue' ? '#D97706' : '#7A304A'}
                                />
                              </View>
                              <View style={styles.cardBody}>
                                <View style={styles.hwBadgeRow}>
                                  <View
                                    style={[
                                      styles.hwStatusPill,
                                      status === 'overdue'
                                        ? { backgroundColor: '#FEF3C7' }
                                        : { backgroundColor: '#F8E2E5' },
                                    ]}
                                  >
                                    <Text
                                      style={[
                                        styles.hwStatusText,
                                        status === 'overdue' && { color: '#B45309' },
                                      ]}
                                    >
                                      {status === 'overdue'
                                        ? 'OVERDUE · LATE ACCEPTED'
                                        : 'PENDING QUEST'}
                                    </Text>
                                  </View>
                                  {quest.due_date && (
                                    <Text
                                      style={[
                                        styles.hwDueText,
                                        dueInfo.urgent && { color: '#B45309', fontWeight: '800' },
                                      ]}
                                    >
                                      {dueInfo.label}
                                    </Text>
                                  )}
                                </View>
                                <Text style={styles.cardTitle}>{quest.name}</Text>
                                <Text style={styles.cardSkill}>{quest.skill_name}</Text>
                                {isLocked && (
                                  <Text style={[styles.lockBadgeText, { marginTop: 4 }]}>
                                    {availabilityMessage(quest.availability)}
                                  </Text>
                                )}
                              </View>
                              <View style={styles.chevronCircle}>
                                <MaterialIcons name="play-arrow" size={20} color="#7A304A" />
                              </View>
                            </TouchableOpacity>
                          );
                        })}
                      </View>
                    </View>
                  )}

                  {completedHomework.length > 0 && (
                    <View>
                      <Text style={styles.hwSectionTitle}>
                        Submitted ({completedHomework.length})
                      </Text>
                      <View style={styles.moduleList}>
                        {completedHomework.map(quest => (
                          <TouchableOpacity
                            key={quest.id}
                            style={[styles.card, styles.cardComplete]}
                            accessibilityLabel={`Open homework: ${quest.name}`}
                            onPress={() =>
                              quest.availability?.available === false
                                ? Alert.alert('Homework locked', availabilityMessage(quest.availability))
                                : router.push({
                                    pathname: '/quest/splash',
                                    params: {
                                      questId: quest.id,
                                      assignmentId: quest.assignment_id,
                                      ...(quest.completion_item_id
                                        ? { completionItemId: quest.completion_item_id }
                                        : {}),
                                    },
                                  } as any)
                            }
                          >
                            <View style={[styles.hwIconBox, { backgroundColor: '#DCFCE7' }]}>
                              <MaterialIcons name="assignment-turned-in" size={24} color="#16A34A" />
                            </View>
                            <View style={styles.cardBody}>
                              <View style={styles.hwBadgeRow}>
                                <View style={[styles.hwStatusPill, { backgroundColor: '#DCFCE7' }]}>
                                  <Text style={[styles.hwStatusText, { color: '#15803D' }]}>
                                    SUBMITTED
                                  </Text>
                                </View>
                              </View>
                              <Text style={styles.cardTitle}>{quest.name}</Text>
                              <Text style={styles.cardSkill}>{quest.skill_name}</Text>
                            </View>
                            <MaterialIcons name="chevron-right" size={22} color="#15803D" />
                          </TouchableOpacity>
                        ))}
                      </View>
                    </View>
                  )}
                </>
              )}
            </View>
          ) : (
            /* activeTab === 'remedial' */
            <View style={{ paddingHorizontal: 16, paddingTop: 6 }}>
              {/* Remedial Hero Banner */}
              <View style={styles.remedialHeroBanner}>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.bannerLabel, { color: '#7E22CE' }]}>TEACHER INTERVENTIONS</Text>
                  <Text style={styles.bannerGrade}>Targeted Remedial Plans</Text>
                  <Text style={styles.bannerClass}>
                    Step-by-step practice and follow-up checks assigned by your teacher based on your quiz results.
                  </Text>
                </View>
                <View style={styles.remedialSparkleBox}>
                  <MaterialIcons name="auto-awesome" size={38} color="#7E22CE" />
                </View>
              </View>

              {remediationsLoading ? (
                <View style={{ paddingVertical: 32, alignItems: 'center' }}>
                  <ActivityIndicator accessibilityLabel="Loading remedial plans" color="#7E22CE" size="large" />
                  <Text style={styles.loadingText}>Loading assigned remedial plans…</Text>
                </View>
              ) : remediations.length === 0 ? (
                <View style={styles.emptyBox}>
                  <MaterialIcons name="verified" size={48} color="#16A34A" />
                  <Text style={styles.emptyTitle}>All Skills on Track!</Text>
                  <Text style={styles.emptySub}>
                    No active remedial plans assigned by your teacher right now. Keep up the great work in your modules!
                  </Text>
                </View>
              ) : (
                <View style={styles.moduleList}>
                  {remediations.map((plan) => {
                    const practiceDone = Boolean(plan.practice_attempt_id && plan.state !== 'practice_ready');
                    const followupDone = Boolean(plan.followup_attempt_id && plan.state === 'followup_complete');

                    return (
                      <View key={plan.id} style={styles.remedialCard}>
                        {/* Header badge & release date */}
                        <View style={styles.remedialCardTop}>
                          <View style={styles.remedialSkillBadge}>
                            <MaterialIcons name="auto-awesome" size={13} color="#7E22CE" />
                            <Text style={styles.remedialSkillBadgeText}>
                              TEACHER REMEDIAL
                            </Text>
                          </View>
                          {plan.released_at && (
                            <Text style={styles.remedialDate}>
                              Released {new Date(plan.released_at).toLocaleDateString()}
                            </Text>
                          )}
                        </View>

                        {/* Skill title & micro-skill focus */}
                        <Text style={styles.remedialTitle}>{plan.skill_name}</Text>
                        {plan.micro_skill_name && (
                          <Text style={styles.remedialMicroSkill}>
                            Focus: {plan.micro_skill_name}
                          </Text>
                        )}

                        {/* Teacher's note / explanation */}
                        {plan.explanation ? (
                          <View style={styles.remedialNoteBox}>
                            <MaterialIcons name="info-outline" size={15} color="#6B21A8" />
                            <Text style={styles.remedialNoteText}>{plan.explanation}</Text>
                          </View>
                        ) : null}

                        {/* Step 1: Practice Quest */}
                        <View style={styles.remedialStepBox}>
                          <View style={styles.remedialStepHeader}>
                            <View
                              style={[
                                styles.remedialStepNum,
                                practiceDone && { backgroundColor: '#DCFCE7' },
                              ]}
                            >
                              {practiceDone ? (
                                <MaterialIcons name="check" size={16} color="#16A34A" />
                              ) : (
                                <Text style={styles.remedialStepNumText}>1</Text>
                              )}
                            </View>
                            <View style={{ flex: 1, marginLeft: 10 }}>
                              <Text style={styles.remedialStepTitle}>
                                {plan.practice?.name || 'Guided Remedial Practice'}
                              </Text>
                              <Text style={styles.remedialStepSub}>
                                {practiceDone
                                  ? 'Practice completed'
                                  : 'Scaffolded practice with step hints and guidance'}
                              </Text>
                            </View>
                            {canOpenAssignment(plan.practice) && (
                              <TouchableOpacity
                                accessibilityRole="button"
                                onPress={() =>
                                  router.push({
                                    pathname: remediationRoute(plan, 'practice'),
                                    params: {
                                      questId: plan.practice!.quest_id,
                                      assignmentId: plan.practice!.id,
                                    },
                                  } as any)
                                }
                                style={[
                                  styles.remedialActionBtn,
                                  practiceDone && { backgroundColor: '#E2E8F0' },
                                ]}
                              >
                                <Text
                                  style={[
                                    styles.remedialActionBtnText,
                                    practiceDone && { color: '#475569' },
                                  ]}
                                >
                                  {practiceDone ? 'Review' : 'Start Practice'}
                                </Text>
                              </TouchableOpacity>
                            )}
                          </View>
                        </View>

                        {/* Step 2: Follow-up Mastery Check */}
                        <View style={styles.remedialStepBox}>
                          <View style={styles.remedialStepHeader}>
                            <View
                              style={[
                                styles.remedialStepNum,
                                followupDone
                                  ? { backgroundColor: '#DCFCE7' }
                                  : !practiceDone && { backgroundColor: '#F1F5F9' },
                              ]}
                            >
                              {followupDone ? (
                                <MaterialIcons name="check" size={16} color="#16A34A" />
                              ) : (
                                <Text
                                  style={[
                                    styles.remedialStepNumText,
                                    !practiceDone && { color: '#94A3B8' },
                                  ]}
                                >
                                  2
                                </Text>
                              )}
                            </View>
                            <View style={{ flex: 1, marginLeft: 10 }}>
                              <Text
                                style={[
                                  styles.remedialStepTitle,
                                  !practiceDone && { color: '#94A3B8' },
                                ]}
                              >
                                {plan.followup?.name || 'Independent Follow-up Check'}
                              </Text>
                              <Text style={styles.remedialStepSub}>
                                {followupDone
                                  ? 'Check submitted'
                                  : canOpenAssignment(plan.followup)
                                    ? 'A fresh question to test your new mastery'
                                    : plan.followup?.detail || 'Complete Step 1 to unlock'}
                              </Text>
                            </View>
                            {canOpenAssignment(plan.followup) && (
                              <TouchableOpacity
                                accessibilityRole="button"
                                onPress={() =>
                                  router.push({
                                    pathname: remediationRoute(plan, 'followup'),
                                    params: {
                                      questId: plan.followup!.quest_id,
                                      assignmentId: plan.followup!.id,
                                    },
                                  } as any)
                                }
                                style={[
                                  styles.remedialActionBtn,
                                  { backgroundColor: '#7A304A' },
                                ]}
                              >
                                <Text style={styles.remedialActionBtnText}>
                                  {followupDone ? 'Review' : 'Take Check'}
                                </Text>
                              </TouchableOpacity>
                            )}
                          </View>
                        </View>

                        {/* Recorded outcome if comparison is recorded */}
                        {plan.comparison_status === 'recorded' && (
                          <View style={styles.remedialOutcomeBox}>
                            <MaterialIcons name="trending-up" size={16} color="#15803D" />
                            <Text style={styles.remedialOutcomeText}>{outcomeText(plan)}</Text>
                          </View>
                        )}
                      </View>
                    );
                  })}
                </View>
              )}
            </View>
          )}
        </ScrollView>
      )}
    </StudentScreen>
  );
}

// ── Styles ────────────────────────────────────────────────────────────────────
const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#FFF4DD' },
  header: {
    flexDirection: 'column',
    alignItems: 'stretch',
    gap: 12,
    paddingHorizontal: 18,
    paddingVertical: 14,
    backgroundColor: 'rgba(255, 250, 235, 0.96)',
    borderWidth: 1.5,
    borderColor: '#E9BC58',
    borderRadius: 20,
    marginHorizontal: 14,
    marginTop: 10,
    marginBottom: 8,
    shadowColor: '#8C4A27',
    shadowOffset: { width: 0, height: 5 },
    shadowOpacity: 0.11,
    shadowRadius: 12,
    elevation: 3,
  },
  headerCopy: { width: '100%', minWidth: 0 },
  headerTitle: { fontSize: 22, fontWeight: '900', color: '#3D2230', letterSpacing: -0.4 },
  headerSub: { fontSize: 12.5, color: '#6E5A4F', marginTop: 2, fontWeight: '600' },
  headerRight: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 },
  offlineBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#FFE9CF',
    paddingHorizontal: 11,
    paddingVertical: 8,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E9BC58',
    minHeight: 38,
  },
  offlineBtnText: { color: '#7A304A', fontSize: 12, fontWeight: '800' },
  overallBadge: {
    marginLeft: 'auto',
    backgroundColor: '#F8E2E5',
    borderRadius: 12,
    paddingHorizontal: 11,
    paddingVertical: 6,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#DDA7B5',
  },
  overallNum: { fontSize: 14, fontWeight: '900', color: '#7A304A' },
  overallLabel: { fontSize: 9, fontWeight: '800', color: '#7A304A' },

  // Segmented Switcher
  segmentContainer: {
    flexDirection: 'row',
    gap: 8,
    marginHorizontal: 14,
    marginBottom: 6,
    padding: 5,
    backgroundColor: '#F5E8D0',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#E9BC58',
  },
  segmentTab: {
    flex: 1,
    minHeight: 42,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    borderRadius: 12,
    paddingHorizontal: 10,
  },
  segmentTabActive: {
    backgroundColor: '#7A304A',
    shadowColor: '#541D31',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.2,
    shadowRadius: 4,
    elevation: 2,
  },
  segmentText: { color: '#542E43', fontSize: 12.5, fontWeight: '800' },
  segmentTextActive: { color: '#FFFFFF' },
  homeworkCountPill: {
    backgroundColor: '#7A304A',
    paddingHorizontal: 7,
    paddingVertical: 1,
    borderRadius: 999,
  },
  homeworkCountText: { color: '#FFFFFF', fontSize: 10, fontWeight: '900' },

  // Search Bar
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginHorizontal: 16,
    marginBottom: 14,
    paddingHorizontal: 14,
    minHeight: 44,
    backgroundColor: '#FFFDF8',
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: '#E9BC58',
  },
  searchInput: {
    flex: 1,
    fontSize: 13.5,
    color: '#3D2230',
    paddingVertical: 8,
  },

  center: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 32 },
  loadingText: { marginTop: 12, color: '#6E5A4F', fontSize: 14, fontWeight: '600' },
  errorText: { fontSize: 14, fontWeight: '700', color: '#593848', textAlign: 'center', marginTop: 12 },
  retryBtn: {
    marginTop: 16,
    backgroundColor: '#7A304A',
    paddingHorizontal: 24,
    paddingVertical: 12,
    borderRadius: 999,
  },
  retryText: { color: '#fff', fontWeight: '800' },

  list: { flex: 1 },

  // Skill Group
  groupsContainer: { paddingHorizontal: 16, gap: 18 },
  skillGroup: {
    backgroundColor: 'rgba(255, 251, 240, 0.85)',
    borderRadius: 20,
    padding: 12,
    borderWidth: 1,
    borderColor: '#EAD7B7',
  },
  skillGroupHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    marginBottom: 10,
    paddingHorizontal: 4,
  },
  skillGroupIcon: {
    width: 30,
    height: 30,
    borderRadius: 10,
    backgroundColor: '#FFE9CF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  skillGroupTitle: { color: '#3D2230', fontSize: 14, fontWeight: '900' },
  skillGroupSub: { color: '#8C4A27', fontSize: 11, fontWeight: '700' },
  skillGroupPill: {
    backgroundColor: '#FFFDF8',
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: '#E9BC58',
  },
  skillGroupPillText: { color: '#7A304A', fontSize: 10.5, fontWeight: '800' },

  banner: {
    marginBottom: 16,
    backgroundColor: '#FFFDF8',
    borderWidth: 1.5,
    borderColor: '#E9BC58',
    borderRadius: 18,
    padding: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  bannerLabel: { color: '#8C4A27', fontSize: 10, fontWeight: '800', letterSpacing: 0.8 },
  bannerGrade: { color: '#3D2230', fontSize: 18, fontWeight: '900', marginTop: 2 },
  bannerClass: { color: '#6E5A4F', fontSize: 12.5, marginTop: 3, lineHeight: 17 },

  emptyBox: {
    marginHorizontal: 16,
    backgroundColor: '#FFFDF8',
    borderRadius: 20,
    padding: 32,
    alignItems: 'center',
    borderWidth: 1.5,
    borderColor: '#E9BC58',
  },
  emptyTitle: { fontSize: 17, fontWeight: '800', color: '#3D2230', marginTop: 12 },
  emptySub: { fontSize: 13, color: '#6E5A4F', textAlign: 'center', marginTop: 6, lineHeight: 19 },

  moduleList: { gap: 10 },

  // Module Card
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFDF8',
    borderRadius: 16,
    padding: 14,
    borderWidth: 1.5,
    borderColor: '#E9BC58',
    shadowColor: '#8C4A27',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06,
    shadowRadius: 6,
    elevation: 2,
  },
  cardComplete: { borderColor: '#86EFAC', backgroundColor: '#F0FDF4' },
  progressArea: { width: 50, height: 50, alignItems: 'center', justifyContent: 'center', borderRadius: 14 },
  cardBody: { flex: 1, marginLeft: 12, marginRight: 6 },
  cardTopMeta: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 2 },
  termTag: { color: '#8C4A27', fontSize: 9.5, fontWeight: '800', letterSpacing: 0.6 },
  cardTitle: { fontSize: 15, fontWeight: '800', color: '#3D2230', lineHeight: 20 },
  cardDesc: { fontSize: 12, color: '#6E5A4F', marginTop: 2 },
  cardSkill: { fontSize: 12.5, color: '#6E5A4F', marginTop: 2, fontWeight: '600' },

  inlineBarWrap: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 8 },
  inlineBarTrack: { flex: 1, height: 6, backgroundColor: '#F2E5CE', borderRadius: 3, overflow: 'hidden' },
  inlineBarFill: { height: '100%', borderRadius: 3 },

  itemMeta: { flexWrap: 'wrap', flexDirection: 'row', alignItems: 'center', marginTop: 8, gap: 6 },
  itemCount: { fontSize: 11, fontWeight: '800', color: '#7A304A' },
  itemCountMuted: { fontSize: 11, fontWeight: '600', color: '#8A675C' },
  typeBadges: { flexDirection: 'row', flexWrap: 'wrap', gap: 5 },
  typeBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: 7,
  },
  typeBadgeLabel: { fontSize: 10, fontWeight: '800' },
  chevronCircle: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: '#FFF2DC',
    alignItems: 'center',
    justifyContent: 'center',
  },

  // Locked Card
  cardLocked: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F7F2E7',
    borderRadius: 16,
    padding: 14,
    borderWidth: 1.5,
    borderColor: '#DDD4C5',
  },
  lockIcon: {
    width: 48,
    height: 48,
    borderRadius: 14,
    backgroundColor: '#EAE2D3',
    alignItems: 'center',
    justifyContent: 'center',
  },
  lockBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    marginTop: 7,
    backgroundColor: '#EFE8DA',
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 4,
    alignSelf: 'flex-start',
  },
  lockBadgeText: { fontSize: 11, fontWeight: '700', color: '#6E5A4F', flexShrink: 1 },

  // Homework Section
  hwSectionTitle: {
    color: '#3D2230',
    fontSize: 15,
    fontWeight: '900',
    marginBottom: 10,
  },
  hwIconBox: {
    width: 48,
    height: 48,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  hwBadgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 6,
    marginBottom: 4,
    flexWrap: 'wrap',
  },
  hwStatusPill: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 6,
  },
  hwStatusText: { color: '#7A304A', fontSize: 9.5, fontWeight: '900', letterSpacing: 0.4 },
  hwDueText: { color: '#6E5A4F', fontSize: 11, fontWeight: '700' },
  // AI Remedial Badge on Module Card
  aiModuleBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#F3E8FF',
    borderWidth: 1,
    borderColor: '#D8B4FE',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
    alignSelf: 'flex-start',
    marginTop: 6,
    marginBottom: 2,
  },
  aiModuleBadgeText: {
    color: '#7E22CE',
    fontSize: 10.5,
    fontWeight: '800',
  },

  // Alert banner on top of modules
  remedialAlertBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: '#FAF5FF',
    borderWidth: 1.5,
    borderColor: '#C084FC',
    borderRadius: 16,
    paddingHorizontal: 14,
    paddingVertical: 12,
    marginHorizontal: 16,
    marginBottom: 12,
  },
  remedialAlertIcon: {
    width: 36,
    height: 36,
    borderRadius: 12,
    backgroundColor: '#F3E8FF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  remedialAlertTitle: {
    color: '#6B21A8',
    fontSize: 13,
    fontWeight: '900',
  },
  remedialAlertSub: {
    color: '#7E22CE',
    fontSize: 11.5,
    fontWeight: '600',
    marginTop: 2,
  },

  // Remedial Hero Banner
  remedialHeroBanner: {
    marginBottom: 16,
    backgroundColor: '#FAF5FF',
    borderWidth: 1.5,
    borderColor: '#D8B4FE',
    borderRadius: 18,
    padding: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  remedialSparkleBox: {
    width: 58,
    height: 58,
    borderRadius: 18,
    backgroundColor: '#F3E8FF',
    alignItems: 'center',
    justifyContent: 'center',
  },

  // Remedial Card
  remedialCard: {
    backgroundColor: '#FFFDF8',
    borderRadius: 18,
    padding: 16,
    borderWidth: 1.5,
    borderColor: '#D8B4FE',
    shadowColor: '#7E22CE',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.08,
    shadowRadius: 8,
    elevation: 2,
    marginBottom: 14,
  },
  remedialCardTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 6,
  },
  remedialSkillBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#F3E8FF',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 7,
    borderWidth: 1,
    borderColor: '#E9D5FF',
  },
  remedialSkillBadgeText: {
    color: '#7E22CE',
    fontSize: 10,
    fontWeight: '900',
    letterSpacing: 0.5,
  },
  remedialDate: {
    color: '#8A675C',
    fontSize: 11,
    fontWeight: '600',
  },
  remedialTitle: {
    fontSize: 17,
    fontWeight: '900',
    color: '#3D2230',
    lineHeight: 22,
  },
  remedialMicroSkill: {
    fontSize: 12.5,
    fontWeight: '700',
    color: '#7E22CE',
    marginTop: 2,
  },
  remedialNoteBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 7,
    backgroundColor: '#F5F3FF',
    borderRadius: 10,
    padding: 10,
    marginTop: 10,
    borderWidth: 1,
    borderColor: '#DDD6FE',
  },
  remedialNoteText: {
    flex: 1,
    fontSize: 12,
    color: '#5B21B6',
    lineHeight: 17,
    fontWeight: '600',
  },
  remedialStepBox: {
    backgroundColor: '#FDFBF7',
    borderRadius: 12,
    padding: 10,
    marginTop: 10,
    borderWidth: 1,
    borderColor: '#EFE6D6',
  },
  remedialStepHeader: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  remedialStepNum: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: '#F3E8FF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  remedialStepNumText: {
    color: '#7E22CE',
    fontSize: 12,
    fontWeight: '900',
  },
  remedialStepTitle: {
    fontSize: 13.5,
    fontWeight: '800',
    color: '#3D2230',
  },
  remedialStepSub: {
    fontSize: 11,
    color: '#786458',
    marginTop: 1,
  },
  remedialActionBtn: {
    backgroundColor: '#7E22CE',
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 10,
    marginLeft: 8,
  },
  remedialActionBtnText: {
    color: '#FFFFFF',
    fontSize: 11.5,
    fontWeight: '900',
  },
  remedialOutcomeBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#DCFCE7',
    borderRadius: 10,
    padding: 10,
    marginTop: 10,
  },
  remedialOutcomeText: {
    flex: 1,
    fontSize: 12,
    fontWeight: '700',
    color: '#15803D',
  },
});
